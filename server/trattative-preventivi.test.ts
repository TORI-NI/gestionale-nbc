import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, preventivi, storico, trattative } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// Trattative e preventivi collegati: il preventivo nasce dalla trattativa e ne porta avanti la fase.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const c = await import("./commerciale");

let db: DbProva;
let persone: Record<"a" | "b" | "ceo", Persona>;
let cliente: typeof clienti.$inferSelect;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const laTrattativa = async (id: number) => (await db.select().from(trattative).where(eq(trattative.id, id)))[0];
const ilPreventivo = async () => (await db.select().from(preventivi))[0];

const anagrafica = { tipo: "Azienda", email: "r@esempio.it", telefono: "055 1", indirizzo: "Via Roma 1", sdi: "M5UXCR1", canale: "Telefono" };

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    a: await aggiungiPersona(db, "M. Bianchi", "comm"),
    b: await aggiungiPersona(db, "S. Verdi", "comm"),
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
  };
  await db.insert(articoli).values({ codice: "MOUSE", nome: "Mouse", tipo: "Periferica", costo: 10, prezzo: 20, qty: 5, soglia: 0 });
  come("a");
  await c.creaCliente(modulo({ ...anagrafica, nome: "Rossi Srl", piva: "01234567897" }));
  [cliente] = await db.select().from(clienti);
}, 60_000);

/** Trattativa aperta di chi agisce adesso, per il cliente indicato. */
async function nuovaTrattativa(clienteId = cliente.id, titolo = "2 Workstation") {
  expect(await c.creaTrattativa(modulo({ clienteId, titolo, valore: 2500, prossimaAzione: "", entro: "" }))).toMatchObject({ ok: true });
  const [t] = await db.select().from(trattative).where(eq(trattative.titolo, titolo));
  return t;
}

/** Preventivo con una voce, collegato alla trattativa, fino allo stato «Approvato». */
async function preventivoApprovato(trattativaId: number) {
  expect(await c.creaPreventivo(modulo({ clienteId: cliente.id, modello: "vuoto", titolo: "Prova", trattativaId }))).toMatchObject({ ok: true });
  const p = await ilPreventivo();
  await c.aggiungiVoce(modulo({ id: p.id, codice: "MOUSE" }));
  expect(await c.confermaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: true });
  return p;
}

describe("preventivo collegato a una trattativa", () => {
  it("si crea collegato e lo storico lo dice", async () => {
    const t = await nuovaTrattativa();
    expect(await c.creaPreventivo(modulo({ clienteId: cliente.id, modello: "vuoto", titolo: "Prova", trattativaId: t.id }))).toMatchObject({ ok: true });
    const p = await ilPreventivo();
    expect(p.trattativaId).toBe(t.id);
    const note = (await db.select().from(storico).where(eq(storico.preventivoId, p.id))).map((s) => s.testo);
    expect(note).toContain("Preventivo creato per la trattativa «2 Workstation»");
  });

  it("senza trattativa resta libero, come prima", async () => {
    expect(await c.creaPreventivo(modulo({ clienteId: cliente.id, modello: "vuoto", titolo: "Prova", trattativaId: "" }))).toMatchObject({ ok: true });
    expect((await ilPreventivo()).trattativaId).toBeNull();
    expect(await c.creaPreventivo(modulo({ clienteId: cliente.id, modello: "vuoto", titolo: "Prova 2" }))).toMatchObject({ ok: true });
  });

  it("l'invio porta la trattativa a «Preventivo inviato» e l'accettazione a «Vinta»", async () => {
    const t = await nuovaTrattativa();
    const p = await preventivoApprovato(t.id);
    expect((await laTrattativa(t.id)).fase).toBe("contatto");

    expect(await c.segnaInviato(modulo({ id: p.id }))).toMatchObject({ ok: true });
    const inviata = await laTrattativa(t.id);
    expect(inviata.fase).toBe("preventivo");
    expect(inviata.aggiornatoIl.getTime()).toBeGreaterThan(t.aggiornatoIl.getTime());

    expect(await c.accettaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: true });
    expect((await laTrattativa(t.id)).fase).toBe("vinta");
    const note = (await db.select().from(storico).where(eq(storico.preventivoId, p.id))).map((s) => s.testo);
    expect(note).toEqual(expect.arrayContaining(["Trattativa «2 Workstation» spostata in «Preventivo inviato»", "Trattativa «2 Workstation» spostata in «Vinta»"]));
  });

  it("chi aveva aperto la trattativa prima dell'invio non salva sopra la nuova fase", async () => {
    const t = await nuovaTrattativa();
    const p = await preventivoApprovato(t.id);
    await c.segnaInviato(modulo({ id: p.id }));
    const esito = await c.spostaTrattativa(modulo({ id: t.id, fase: "valutazione", aggiornatoIl: t.aggiornatoIl.toISOString(), cambiati: "fase" }));
    expect(esito).toMatchObject({ ok: false });
    expect((await laTrattativa(t.id)).fase).toBe("preventivo");
  });

  it("una trattativa persa non si riapre accettando il preventivo", async () => {
    const t = await nuovaTrattativa();
    const p = await preventivoApprovato(t.id);
    await c.segnaInviato(modulo({ id: p.id }));
    const ora = await laTrattativa(t.id);
    expect(await c.spostaTrattativa(modulo({ id: t.id, fase: "persa", aggiornatoIl: ora.aggiornatoIl.toISOString(), cambiati: "fase" }))).toMatchObject({ ok: true });
    expect(await c.accettaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: true });
    expect((await laTrattativa(t.id)).fase).toBe("persa");
  });

  it("non si collega a trattative di un altro cliente, di un altro commerciale o già concluse", async () => {
    await c.creaCliente(modulo({ ...anagrafica, nome: "Bianchi Spa", piva: "12345678903" }));
    const [altro] = await db.select().from(clienti).where(eq(clienti.nome, "Bianchi Spa"));
    const diAltroCliente = await nuovaTrattativa(altro.id, "Server");
    const crea = (trattativaId: number) => c.creaPreventivo(modulo({ clienteId: cliente.id, modello: "vuoto", titolo: "Prova", trattativaId }));
    expect(await crea(diAltroCliente.id)).toMatchObject({ ok: false, messaggio: "La trattativa «Server» è di un altro cliente." });

    come("b");
    const diB = await nuovaTrattativa(cliente.id, "Monitor");
    come("a");
    expect(await crea(diB.id)).toMatchObject({ ok: false, messaggio: "Trattativa non disponibile o modifica non autorizzata." });

    const chiusa = await nuovaTrattativa(cliente.id, "Chiusa");
    await c.spostaTrattativa(modulo({ id: chiusa.id, fase: "vinta", aggiornatoIl: chiusa.aggiornatoIl.toISOString(), cambiati: "fase" }));
    expect(await crea(chiusa.id)).toMatchObject({ ok: false, messaggio: "La trattativa «Chiusa» è conclusa: non riceve nuovi preventivi." });
    expect(await db.select().from(preventivi)).toHaveLength(0);

    come("ceo");
    expect(await crea(diB.id)).toMatchObject({ ok: true });
  });
});
