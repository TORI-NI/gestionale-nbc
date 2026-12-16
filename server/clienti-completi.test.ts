import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, notifiche, preventivi, storico } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { accettaPreventivo, aggiungiVoce, confermaPreventivo, creaCliente, creaPreventivo, salvaAnagrafica, salvaDatiFiscali, segnaInviato } = await import("./commerciale");

let db: DbProva;
let comm: Persona;
let amm: Persona;
const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const azienda = { tipo: "Azienda", nome: "Prova Srl", email: "prova@esempio.it", telefono: "055 123456", indirizzo: "Via Roma 1, Firenze", piva: "01234567897", sdi: "M5UXCR1", canale: "Telefono" };
const stato = async () => (await db.select().from(preventivi))[0].stato;

/** Preventivo in bozza con una voce, per un cliente inserito direttamente (anche incompleto, come i clienti già esistenti). */
async function bozzaPer(campi: Partial<typeof clienti.$inferInsert>) {
  const [c] = await db.insert(clienti).values({ codice: "CL-00009", tipo: "Azienda", nome: "Vecchio Cliente Srl", email: "v@esempio.it", responsabileId: comm.id, ...campi }).returning();
  await db.insert(articoli).values({ codice: "MOUSE", nome: "Mouse", tipo: "Periferica", costo: 10, prezzo: 20, qty: 5, soglia: 0 });
  expect(await creaPreventivo(modulo({ clienteId: c.id, modello: "vuoto", titolo: "Prova" }))).toMatchObject({ ok: true });
  const [p] = await db.select().from(preventivi);
  await aggiungiVoce(modulo({ id: p.id, codice: "MOUSE" }));
  return { c, p };
}

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  comm = await aggiungiPersona(db, "M. Bianchi", "comm");
  amm = await aggiungiPersona(db, "A. Conti", "amm");
  ambiente.io = comm;
}, 60_000);

describe("registrazione veloce del cliente (#39, #64)", () => {
  it("non crea un cliente con solo nome ed email: servono anche telefono e canale", async () => {
    const r = await creaCliente(modulo({ tipo: "Azienda", nome: "Solo Nome Srl", email: "solo@esempio.it", canale: "Email" }));
    expect(r).toMatchObject({ ok: false, messaggio: "Telefono: campo obbligatorio" });
    const senzaCanale = await creaCliente(modulo({ tipo: "Azienda", nome: "Solo Nome Srl", email: "solo@esempio.it", telefono: "055 1" }));
    expect(senzaCanale).toMatchObject({ ok: false, messaggio: "Canale: scegli da dove arriva il cliente" });
    expect(await db.select().from(clienti)).toHaveLength(0);
  });

  it("con nome, telefono, email e canale il cliente si salva subito e dice cosa manca", async () => {
    const r = await creaCliente(modulo({ tipo: "Azienda", nome: "Veloce Srl", email: "v@esempio.it", telefono: "055 1", canale: "Telefono" }));
    expect(r).toMatchObject({ ok: true, messaggio: "Cliente aggiunto, da completare: mancano Indirizzo, Partita IVA, Codice SDI o PEC" });
    expect((await db.select().from(clienti))[0]).toMatchObject({ canale: "Telefono", archiviatoIl: null });
  });

  it("crea il cliente completo quando ci sono tutti i dati", async () => {
    expect(await creaCliente(modulo(azienda))).toMatchObject({ ok: true, messaggio: "Cliente aggiunto" });
    expect(await creaCliente(modulo({ tipo: "Privato", nome: "Mario Rossi", email: "m@esempio.it", telefono: "333 1", indirizzo: "Via Po 2", codiceFiscale: "RSSMRA80A01H501U", canale: "Negozio" }))).toMatchObject({ ok: true });
  });

  it("l'anagrafica si salva anche incompleta, e completandola il cliente diventa attivo", async () => {
    await creaCliente(modulo({ ...azienda, sdi: "" }));
    const [c] = await db.select().from(clienti);
    expect(await salvaAnagrafica(modulo({ ...azienda, id: c.id, telefono: "055 2", aggiornatoIl: c.aggiornatoIl.toISOString() }))).toMatchObject({ ok: true, messaggio: "Anagrafica di CL-00001 salvata, da completare: manca Codice SDI o PEC" });
    const [aggiornato] = await db.select().from(clienti);
    ambiente.io = amm;
    expect(await salvaDatiFiscali(modulo({ ...azienda, id: c.id, aggiornatoIl: aggiornato.aggiornatoIl.toISOString() }))).toMatchObject({ ok: true, messaggio: "Anagrafica di CL-00001 completa: il cliente è attivo" });
  });

  it("«Non indicato» resta solo ai clienti registrati prima del canale", async () => {
    await creaCliente(modulo(azienda));
    const [c] = await db.select().from(clienti);
    expect(await salvaAnagrafica(modulo({ ...azienda, id: c.id, canale: "Non indicato", aggiornatoIl: c.aggiornatoIl.toISOString() }))).toMatchObject({ ok: false, messaggio: "Canale: scegli da dove arriva il cliente." });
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
    await salvaAnagrafica(modulo({ ...azienda, id: c.id, nome: c.nome, email: c.email, aggiornatoIl: c.aggiornatoIl.toISOString() }));
    const [aggiornato] = await db.select().from(clienti).where(eq(clienti.id, c.id));
    ambiente.io = amm;
    await salvaDatiFiscali(modulo({ ...azienda, id: c.id, aggiornatoIl: aggiornato.aggiornatoIl.toISOString() }));
    ambiente.io = comm;
    expect(await confermaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: true });
    expect(await stato()).toBe("Approvato");
    expect((await db.select().from(clienti).where(eq(clienti.id, c.id)))[0].sdi).toBe("M5UXCR1");
  });
});

describe("preventivo per un privato con dati fiscali mancanti (#100)", () => {
  it("si conferma, si invia e si accetta: resta scritto nello storico e avvisa il responsabile (se non è stato lui) e l'amministrazione", async () => {
    const { p } = await bozzaPer({ tipo: "Privato", nome: "Luca Neri", telefono: "333 1", indirizzo: "Via Po 2" });
    ambiente.io = await aggiungiPersona(db, "N. Bartoli", "ceo");
    expect(await confermaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: true });
    ambiente.io = comm;
    expect(await segnaInviato(modulo({ id: p.id }))).toMatchObject({ ok: true });
    expect(await accettaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: true });
    // #109: invio e risposta danno il tempo di decisione
    const [datato] = await db.select().from(preventivi).where(eq(preventivi.id, p.id));
    expect(datato.inviatoIl).not.toBeNull();
    expect(datato.decisoIl!.getTime()).toBeGreaterThanOrEqual(datato.inviatoIl!.getTime());
    const note = (await db.select().from(storico).where(eq(storico.preventivoId, p.id))).map((n) => n.testo);
    expect(note).toContain("Confermato con anagrafica incompleta: manca Codice fiscale");
    expect(note).toContain("Inviato con anagrafica incompleta: manca Codice fiscale");
    const avvisi = await db.select().from(notifiche);
    expect(avvisi.filter((a) => a.staffId === comm.id && a.testo.includes("mancano dati fiscali"))).toHaveLength(1);
    expect(avvisi.some((a) => a.staffId === amm.id && a.testo.includes("non ha codice fiscale"))).toBe(true);
  });

  it("un'azienda incompleta resta bloccata", async () => {
    const { p } = await bozzaPer({ telefono: "055 1" });
    expect(await confermaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: false });
    expect(await stato()).toBe("Bozza");
  });
});
