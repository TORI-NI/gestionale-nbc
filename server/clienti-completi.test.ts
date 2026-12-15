import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, preventivi } from "@/db/schema";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { aggiungiVoce, confermaPreventivo, creaCliente, creaPreventivo, salvaCliente } = await import("./commerciale");

let db: DbProva;
const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const azienda = { tipo: "Azienda", nome: "Prova Srl", email: "prova@esempio.it", telefono: "055 123456", indirizzo: "Via Roma 1, Firenze", piva: "01234567897", sdi: "M5UXCR1" };
const stato = async () => (await db.select().from(preventivi))[0].stato;

/** Preventivo in bozza con una voce, per un cliente inserito direttamente (anche incompleto, come i clienti già esistenti). */
async function bozzaPer(campi: Partial<typeof clienti.$inferInsert>) {
  const [c] = await db.insert(clienti).values({ codice: "CL-00009", tipo: "Azienda", nome: "Vecchio Cliente Srl", email: "v@esempio.it", ...campi }).returning();
  await db.insert(articoli).values({ codice: "MOUSE", nome: "Mouse", tipo: "Periferica", costo: 10, prezzo: 20, qty: 5, soglia: 0 });
  expect(await creaPreventivo(modulo({ clienteId: c.id, modello: "vuoto", titolo: "Prova" }))).toMatchObject({ ok: true });
  const [p] = await db.select().from(preventivi);
  await aggiungiVoce(modulo({ id: p.id, codice: "MOUSE" }));
  return { c, p };
}

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  ambiente.io = await aggiungiPersona(db, "M. Bianchi", "comm");
}, 60_000);

describe("campi obbligatori del cliente (#39)", () => {
  it("non crea un cliente con solo nome ed email, e dice cosa manca", async () => {
    const r = await creaCliente(modulo({ tipo: "Azienda", nome: "Solo Nome Srl", email: "solo@esempio.it" }));
    expect(r).toMatchObject({ ok: false, messaggio: "Anagrafica incompleta: mancano Telefono, Indirizzo, Partita IVA, Codice SDI o PEC." });
    expect(await db.select().from(clienti)).toHaveLength(0);
  });

  it("crea il cliente quando i dati obbligatori ci sono", async () => {
    expect(await creaCliente(modulo(azienda))).toMatchObject({ ok: true });
    expect(await creaCliente(modulo({ tipo: "Privato", nome: "Mario Rossi", email: "m@esempio.it", telefono: "333 1", indirizzo: "Via Po 2", codiceFiscale: "RSSMRA80A01H501U" }))).toMatchObject({ ok: true });
  });

  it("salvando l'anagrafica non si possono togliere i dati obbligatori", async () => {
    await creaCliente(modulo(azienda));
    const [c] = await db.select().from(clienti);
    const r = await salvaCliente(modulo({ ...azienda, id: c.id, telefono: "", aggiornatoIl: c.aggiornatoIl.toISOString() }));
    expect(r).toMatchObject({ ok: false, messaggio: "Anagrafica incompleta: manca Telefono." });
    expect((await db.select().from(clienti))[0].telefono).toBe("055 123456");
  });
});

describe("preventivo solo con cliente completo (#40)", () => {
  it("con il cliente incompleto la bozza si prepara, ma non si conferma; il messaggio porta all'anagrafica", async () => {
    const { p } = await bozzaPer({ piva: "01234567897" });
    const r = await confermaPreventivo(modulo({ id: p.id }));
    expect(r).toMatchObject({
      ok: false,
      messaggio: "Prima di emettere il preventivo completa l'anagrafica di Vecchio Cliente Srl: mancano Telefono, Indirizzo, Codice SDI o PEC.",
      link: { href: "/clienti/CL-00009", testo: "Completa CL-00009" },
    });
    expect(await stato()).toBe("Bozza");
  });

  it("completata l'anagrafica, il preventivo si conferma", async () => {
    const { c, p } = await bozzaPer({ piva: "01234567897" });
    await salvaCliente(modulo({ ...azienda, id: c.id, nome: c.nome, email: c.email, aggiornatoIl: c.aggiornatoIl.toISOString() }));
    expect(await confermaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: true });
    expect(await stato()).toBe("Approvato");
    expect((await db.select().from(clienti).where(eq(clienti.id, c.id)))[0].sdi).toBe("M5UXCR1");
  });
});
