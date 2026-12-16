import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienti, commercialistaLog, notifiche, ordineRighe, ordini, preventivi, richiesteEliminazione, storico } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// #84: il magazzino archivia gli ordini spediti; un ordine nato per errore si elimina finché non ha mosso merce.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { archiviaScheda, decidiEliminazione, eliminaScheda, ripristinaScheda } = await import("./archivio");
const { concludiEliminazioni } = await import("./eliminazioni");

let db: DbProva;
let persone: Record<"ceo" | "mag" | "comm" | "tec", Persona>;
let ordine: typeof ordini.$inferSelect;
let preventivo: typeof preventivi.$inferSelect;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const archivia = () => archiviaScheda(modulo({ tipo: "Ordine", id: ordine.id, motivo: "Spedito e chiuso", dettagli: "" }));
const elimina = () => eliminaScheda(modulo({ tipo: "Ordine", id: ordine.id, motivo: "Accettazione registrata per errore" }));
const lOrdine = async () => (await db.select().from(ordini).where(eq(ordini.id, ordine.id)))[0];

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
    mag: await aggiungiPersona(db, "G. Russo", "mag"),
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
  };
  const [c] = await db.insert(clienti).values({ codice: "CL-1", tipo: "Azienda", nome: "Rossi Srl", email: "r@prova.example", responsabileId: persone.comm.id }).returning();
  [preventivo] = await db.insert(preventivi).values({ codice: "PV-1", clienteId: c.id, responsabileId: persone.comm.id, titolo: "Workstation", stato: "Accettato" }).returning();
  [ordine] = await db.insert(ordini).values({ codice: "OC-1", preventivoId: preventivo.id, clienteId: c.id, titolo: "Workstation", tecnicoId: persone.tec.id }).returning();
  await db.insert(ordineRighe).values({ ordineId: ordine.id, descrizione: "Montaggio", servizio: true, qty: 1 });
  await db.insert(storico).values({ ordineId: ordine.id, testo: "Ordine creato", autore: "M. Bianchi" });
}, 60_000);

describe("archiviare gli ordini (#84)", () => {
  it("il magazzino archivia e ripristina solo gli ordini pronti; commerciale e tecnico no", async () => {
    come("mag");
    expect(await archivia()).toMatchObject({ ok: false, messaggio: "L'ordine OC-1 è ancora in lavorazione: si archivia quando è pronto o spedito." });
    await db.update(ordini).set({ stato: "Pronto / Spedito" });
    for (const chi of ["comm", "tec"] as const) {
      come(chi);
      expect(await archivia()).toMatchObject({ ok: false });
    }
    come("mag");
    expect(await archivia()).toMatchObject({ ok: true });
    expect((await lOrdine()).archiviatoIl).not.toBeNull();
    expect(await ripristinaScheda(modulo({ tipo: "Ordine", id: ordine.id }))).toMatchObject({ ok: true });
    expect((await lOrdine()).archiviatoIl).toBeNull();
  });
});

describe("eliminare un ordine nato per errore (#84)", () => {
  it("il magazzino chiede, il CEO approva: l'ordine sparisce e il preventivo torna «Inviato» con avviso a commerciale e tecnico", async () => {
    come("mag");
    expect(await elimina()).toMatchObject({ ok: true, messaggio: "Richiesta di eliminazione inviata al CEO: Ordine OC-1" });
    come("ceo");
    const [r] = await db.select().from(richiesteEliminazione);
    expect(await decidiEliminazione(modulo({ id: r.id, esito: "Approvata", commento: "" }))).toMatchObject({ ok: true });
    await db.update(richiesteEliminazione).set({ eseguiIl: new Date(Date.now() - 1000) });
    await concludiEliminazioni();
    expect(await db.select().from(ordini)).toHaveLength(0);
    const [p] = await db.select().from(preventivi);
    expect(p.stato).toBe("Inviato");
    const avvisi = await db.select().from(notifiche);
    for (const chi of ["comm", "tec"] as const) expect(avvisi.some((a) => a.staffId === persone[chi].id && a.testo === "Ordine OC-1 eliminato dal CEO: PV-1 torna «Inviato»")).toBe(true);
  });

  it("non si elimina dopo il prelievo dei pezzi o dopo un invio al commercialista", async () => {
    come("ceo");
    await db.update(ordini).set({ prelevatoIl: new Date() });
    expect(await elimina()).toMatchObject({ ok: false, messaggio: "Ordine OC-1 non si può eliminare: ha ancora i pezzi già prelevati dal magazzino. Puoi archiviarlo." });
    await db.update(ordini).set({ prelevatoIl: null });
    await db.insert(commercialistaLog).values({ data: "2999-01-01", direzione: "Inviato", oggetto: "Pacchetto" });
    expect(await elimina()).toMatchObject({ ok: false, messaggio: "Ordine OC-1 non si può eliminare: ha ancora un invio al commercialista dopo l'accettazione. Puoi archiviarlo." });
  });
});
