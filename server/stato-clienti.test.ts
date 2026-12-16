import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienti, notifiche, richiesteEliminazione } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// #95: niente più «Disattiva cliente». Commerciale di riferimento e Amministrazione archiviano;
// l'archivio, il ripristino e l'eliminazione dei clienti sono solo del CEO.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { creaPreventivo, creaTrattativa, salvaAnagrafica, salvaDatiFiscali } = await import("./commerciale");
const { archiviaScheda, eliminaScheda, ripristinaScheda } = await import("./archivio");

let db: DbProva;
let persone: Record<"comm" | "amm" | "ceo", Persona>;
let cliente: typeof clienti.$inferSelect;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const rileggi = async () => (await db.select().from(clienti).where(eq(clienti.id, cliente.id)))[0];
const archivia = () => archiviaScheda(modulo({ tipo: "Cliente", id: cliente.id, motivo: "Attività cessata" }));
const ripristina = () => ripristinaScheda(modulo({ tipo: "Cliente", id: cliente.id }));
const elimina = () => eliminaScheda(modulo({ tipo: "Cliente", id: cliente.id, motivo: "Doppione" }));
const SOLO_CEO = { ok: false, messaggio: "I clienti archiviati li gestisce solo il CEO." };

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    amm: await aggiungiPersona(db, "A. Conti", "amm"),
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
  };
  [cliente] = await db
    .insert(clienti)
    .values({ codice: "CL-00001", tipo: "Azienda", nome: "Prova Srl", email: "p@esempio.it", telefono: "055 1", indirizzo: "Via Roma 1", piva: "01234567897", sdi: "M5UXCR1", canale: "Telefono", responsabileId: persone.comm.id })
    .returning();
}, 60_000);

describe("clienti in archivio (#95)", () => {
  it("il commerciale di riferimento archivia: il cliente passa al CEO, che riceve un avviso", async () => {
    come("comm");
    expect(await archivia()).toMatchObject({ ok: true, messaggio: "Cliente CL-00001 Prova Srl archiviato. Motivo: Attività cessata" });
    expect(await rileggi()).toMatchObject({ archiviatoDaId: persone.comm.id, motivoArchivio: "Attività cessata" });
    const [avviso] = await db.select().from(notifiche).where(eq(notifiche.staffId, persone.ceo.id));
    expect(avviso).toMatchObject({ testo: "M. Bianchi ha archiviato: Cliente CL-00001 Prova Srl", href: "/clienti/CL-00001" });
  });

  it("commerciale e Amministrazione non ripristinano e non eliminano; il CEO sì", async () => {
    come("amm");
    expect(await archivia()).toMatchObject({ ok: true });
    for (const chi of ["comm", "amm"] as const) {
      come(chi);
      expect(await ripristina(), chi).toMatchObject(SOLO_CEO);
      expect(await elimina(), chi).toMatchObject(SOLO_CEO);
    }
    expect(await db.select().from(richiesteEliminazione)).toHaveLength(0);
    come("ceo");
    expect(await ripristina()).toMatchObject({ ok: true });
    expect((await rileggi()).archiviatoIl).toBeNull();
  });

  it("un cliente attivo non si elimina, nemmeno dal CEO", async () => {
    come("ceo");
    expect(await elimina()).toMatchObject({ ok: false, messaggio: "Cliente CL-00001 Prova Srl: un cliente si elimina solo dall'archivio. Prima archivialo." });
    await archivia();
    expect(await elimina()).toMatchObject({ ok: true });
  });

  it("un cliente archiviato non riceve nuove trattative né preventivi", async () => {
    come("comm");
    await archivia();
    const messaggio = "Il cliente Prova Srl (CL-00001) è archiviato: ripristinalo per aprire nuove trattative o preventivi.";
    expect(await creaTrattativa(modulo({ clienteId: cliente.id, titolo: "Nuova", valore: 100, entro: "" }))).toMatchObject({ ok: false, messaggio });
    expect(await creaPreventivo(modulo({ clienteId: cliente.id, modello: "vuoto", titolo: "Nuovo" }))).toMatchObject({ ok: false, messaggio });
  });

  it("l'Amministrazione può modificare anagrafica e dati fiscali", async () => {
    come("amm");
    expect(await salvaAnagrafica(modulo({ id: cliente.id, nome: cliente.nome, email: cliente.email, telefono: "055 2", indirizzo: cliente.indirizzo, aggiornatoIl: cliente.aggiornatoIl.toISOString() }))).toMatchObject({ ok: true });
    const aggiornato = await rileggi();
    expect(await salvaDatiFiscali(modulo({ id: cliente.id, piva: cliente.piva, sdi: "ABCDEFG", aggiornatoIl: aggiornato.aggiornatoIl.toISOString() }))).toMatchObject({ ok: true });
    expect(await rileggi()).toMatchObject({ telefono: "055 2", sdi: "ABCDEFG" });
  });
});
