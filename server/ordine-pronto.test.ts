import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienti, ordineRighe, ordini } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// #98: un ordine «Pronto / Spedito» è un riepilogo in sola lettura; restano solo DDT e spedizione.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { aggiornaStatoOrdine, assegnaOrdine, registraSpedizione, richiediModifica, salvaNoteTecniche, salvaSeriali, segnaPronto } = await import("./operativo");

let db: DbProva;
let persone: Record<"ceo" | "mag" | "tec", Persona>;
let ordine: typeof ordini.$inferSelect;
let riga: typeof ordineRighe.$inferSelect;

const modulo = (campi: Record<string, string | number | boolean>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const PRONTO = { ok: false, messaggio: "L'ordine OC-1 è pronto: non si modifica più." };

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = { ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"), mag: await aggiungiPersona(db, "G. Russo", "mag"), tec: await aggiungiPersona(db, "L. Marini", "tec") };
  const [c] = await db.insert(clienti).values({ codice: "CL-1", tipo: "Azienda", nome: "Rossi Srl", email: "r@prova.example", responsabileId: persone.ceo.id }).returning();
  [ordine] = await db.insert(ordini).values({ codice: "OC-1", clienteId: c.id, titolo: "Workstation", stato: "Pronto / Spedito", tecnicoId: persone.tec.id, prelevatoIl: new Date() }).returning();
  [riga] = await db.insert(ordineRighe).values({ ordineId: ordine.id, descrizione: "Montaggio", servizio: true, qty: 1 }).returning();
}, 60_000);

describe("ordine pronto in sola lettura (#98)", () => {
  it("il tecnico non cambia più stato, seriali, note, componenti né chiede modifiche", async () => {
    come("tec");
    const versione = { aggiornatoIl: ordine.aggiornatoIl.toISOString() };
    expect(await aggiornaStatoOrdine(modulo({ id: ordine.id, stato: "Test & collaudo" }))).toMatchObject(PRONTO);
    expect(await segnaPronto(modulo({ id: ordine.id, rigaId: riga.id, pronto: false }))).toMatchObject(PRONTO);
    expect(await salvaSeriali(modulo({ id: ordine.id, rigaId: riga.id, seriali: "SN1", aggiornatoIl: riga.aggiornatoIl.toISOString() }))).toMatchObject(PRONTO);
    expect(await salvaNoteTecniche(modulo({ id: ordine.id, note: "altro", ...versione }))).toMatchObject(PRONTO);
    expect(await richiediModifica(modulo({ id: ordine.id, oggetto: "Case più grande" }))).toMatchObject(PRONTO);
    come("mag");
    expect(await assegnaOrdine(modulo({ id: ordine.id, tecnicoId: persone.tec.id }))).toMatchObject(PRONTO);
    expect((await db.select().from(ordini).where(eq(ordini.id, ordine.id)))[0].stato).toBe("Pronto / Spedito");
  });

  it("il magazzino affida l'ordine pronto al corriere una volta sola", async () => {
    come("mag");
    expect(await registraSpedizione(modulo({ id: ordine.id, corriere: "BRT", tracking: "123" }))).toMatchObject({ ok: true });
    expect(await registraSpedizione(modulo({ id: ordine.id, corriere: "GLS", tracking: "456" }))).toMatchObject({ ok: false, messaggio: "L'ordine OC-1 è già stato affidato a BRT." });
  });
});
