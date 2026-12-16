import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, modificheFiscali, notifiche, ordini, preventivi, preventivoRighe, richiesteProroga, storico } from "@/db/schema";
import { aggiungiGiorni, oggi } from "@/lib/formato";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// #61: permessi su preventivi e clienti. Le azioni girano davvero su un Postgres in memoria.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const c = await import("./commerciale");

let db: DbProva;
let persone: Record<"a" | "b" | "amm" | "ceo", Persona>;
let cliente: typeof clienti.$inferSelect;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const rifiutato = { ok: false, messaggio: "Preventivo di un altro commerciale: puoi solo consultarlo." };
const versione = (riga: { aggiornatoIl: Date }) => riga.aggiornatoIl.toISOString();
const ilPreventivo = async () => (await db.select().from(preventivi))[0];
const ilCliente = async () => (await db.select().from(clienti).where(eq(clienti.id, cliente.id)))[0];
const avvisiDi = async (chi: keyof typeof persone) => (await db.select().from(notifiche).where(eq(notifiche.staffId, persone[chi].id))).map((n) => n.testo);
const testiStorico = async () => (await db.select().from(storico).orderBy(storico.id)).map((s) => s.testo);

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    a: await aggiungiPersona(db, "M. Bianchi", "comm"),
    b: await aggiungiPersona(db, "S. Verdi", "comm"),
    amm: await aggiungiPersona(db, "A. Conti", "amm"),
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
  };
  await db.insert(articoli).values({ codice: "MOUSE", nome: "Mouse", tipo: "Periferica", costo: 10, prezzo: 20, qty: 5, soglia: 0 });
  come("a");
  await c.creaCliente(modulo({ tipo: "Azienda", nome: "Rossi Srl", email: "r@esempio.it", telefono: "055 1", indirizzo: "Via Roma 1", piva: "01234567897", sdi: "M5UXCR1", canale: "Telefono" }));
  [cliente] = await db.select().from(clienti);
}, 60_000);

/** Preventivo di A con una voce. */
async function preventivoDiA() {
  come("a");
  await c.creaPreventivo(modulo({ clienteId: cliente.id, modello: "vuoto", titolo: "Prova" }));
  const p = await ilPreventivo();
  await c.aggiungiVoce(modulo({ id: p.id, codice: "MOUSE" }));
  return p;
}

describe("preventivi di un altro commerciale (#61)", () => {
  it("B non modifica, conferma, invia né accetta il preventivo di A; il CEO sì", async () => {
    const p = await preventivoDiA();
    const [riga] = await db.select().from(preventivoRighe);
    come("b");
    expect(await c.aggiungiVoce(modulo({ id: p.id, codice: "MOUSE" }))).toMatchObject(rifiutato);
    expect(await c.salvaVoce(modulo({ id: p.id, rigaId: riga.id, qty: 3, aggiornatoIl: versione(riga) }))).toMatchObject(rifiutato);
    expect(await c.rimuoviVoce(modulo({ id: p.id, rigaId: riga.id }))).toMatchObject(rifiutato);
    expect(await c.confermaPreventivo(modulo({ id: p.id }))).toMatchObject(rifiutato);
    expect(await c.salvaScadenza(modulo({ id: p.id, scadenza: aggiungiGiorni(oggi(), 5), promemoriaGiorni: 3, priorita: "Alta", aggiornatoIl: versione(p) }))).toMatchObject(rifiutato);
    await db.update(preventivi).set({ stato: "Approvato" });
    expect(await c.segnaInviato(modulo({ id: p.id }))).toMatchObject(rifiutato);
    await db.update(preventivi).set({ stato: "Inviato" });
    expect(await c.accettaPreventivo(modulo({ id: p.id }))).toMatchObject(rifiutato);
    expect((await db.select().from(preventivoRighe))[0].qty).toBe(1);

    come("ceo");
    expect(await c.accettaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: true });
  });

  it("il CEO riassegna il preventivo: ora lo modifica B", async () => {
    const p = await preventivoDiA();
    come("ceo");
    expect(await c.assegnaResponsabilePreventivo(modulo({ id: p.id, responsabileId: persone.b.id }))).toMatchObject({ ok: true });
    come("b");
    expect(await c.aggiungiVoce(modulo({ id: p.id, codice: "MOUSE" }))).toMatchObject({ ok: true });
    expect(await avvisiDi("b")).toContain(`Ora sei il responsabile del preventivo ${p.codice}`);
  });
});

describe("note nella cronologia del preventivo (#99)", () => {
  it("anche B e il CEO annotano il preventivo di A, in qualunque stato; l'Amministrazione no, e la nota vuota no", async () => {
    const p = await preventivoDiA();
    await db.update(preventivi).set({ stato: "Accettato" });
    come("b");
    expect(await c.aggiungiNotaPreventivo(modulo({ id: p.id, nota: "Il cliente chiede la consegna a gennaio" }))).toMatchObject({ ok: true, messaggio: "Nota salvata" });
    come("ceo");
    expect(await c.aggiungiNotaPreventivo(modulo({ id: p.id, nota: "Ok per gennaio" }))).toMatchObject({ ok: true });
    expect(await c.aggiungiNotaPreventivo(modulo({ id: p.id, nota: "  " }))).toMatchObject({ ok: false, messaggio: "Nota: campo obbligatorio" });
    come("amm");
    expect(await c.aggiungiNotaPreventivo(modulo({ id: p.id, nota: "Prova" }))).toMatchObject({ ok: false });
    const note = await db.select().from(storico).where(eq(storico.preventivoId, p.id));
    expect(note.filter((n) => n.testo.includes("gennaio")).map((n) => [n.testo, n.autore])).toEqual([
      ["Il cliente chiede la consegna a gennaio", "S. Verdi"],
      ["Ok per gennaio", "N. Bartoli"],
    ]);
  });
});

describe("scadenza dei preventivi (#61)", () => {
  const scadenza = async (p: { id: number }, giorni: number, extra: Record<string, string> = {}) => {
    const attuale = (await db.select().from(preventivi).where(eq(preventivi.id, p.id)))[0];
    return c.salvaScadenza(modulo({ id: p.id, scadenza: aggiungiGiorni(oggi(), giorni), promemoriaGiorni: 3, priorita: "Media", aggiornatoIl: versione(attuale), ...extra }));
  };

  it("entro 30 giorni il responsabile la sposta; oltre va al CEO; lo storico tiene la data di prima e quella nuova", async () => {
    const p = await preventivoDiA();
    expect(await scadenza(p, 20)).toMatchObject({ ok: true, messaggio: `Scadenza di ${p.codice} aggiornata` });
    expect((await ilPreventivo()).scadenza).toBe(aggiungiGiorni(oggi(), 20));

    expect(await scadenza(p, 40, { motivo: "Il cliente aspetta il budget" })).toMatchObject({ ok: true, messaggio: `Nuova scadenza di ${p.codice} inviata al CEO per l'approvazione` });
    expect((await ilPreventivo()).scadenza).toBe(aggiungiGiorni(oggi(), 20));
    expect(await avvisiDi("ceo")).toContain(`Proroga del preventivo ${p.codice} al ${aggiungiGiorni(oggi(), 40).split("-").reverse().join("/")} da approvare`);

    const [r] = await db.select().from(richiesteProroga);
    come("ceo");
    expect(await c.decidiProroga(modulo({ id: r.id, esito: "Rifiutata" }))).toMatchObject({ ok: false });
    expect(await c.decidiProroga(modulo({ id: r.id, esito: "Approvata" }))).toMatchObject({ ok: true });
    expect((await ilPreventivo()).scadenza).toBe(aggiungiGiorni(oggi(), 40));
    expect((await testiStorico()).filter((t) => t.includes("cadenza") || t.includes("Proroga"))).toHaveLength(3);
  });

  it("B non cambia la scadenza del preventivo di A", async () => {
    const p = await preventivoDiA();
    come("b");
    expect(await scadenza(p, 10)).toMatchObject(rifiutato);
  });

  it("preventivo scaduto: non si accetta; la proroga va al CEO anche entro i 30 giorni", async () => {
    const p = await preventivoDiA();
    await db.update(preventivi).set({ stato: "Inviato", scadenza: aggiungiGiorni(oggi(), -1) });
    expect(await c.accettaPreventivo(modulo({ id: p.id }))).toMatchObject({ ok: false, messaggio: expect.stringMatching(/^Preventivo scaduto il .*: chiedi al CEO di prorogarlo\.$/) });
    expect(await db.select().from(ordini)).toHaveLength(0);

    expect(await scadenza(p, 5)).toMatchObject({ ok: true, messaggio: `Nuova scadenza di ${p.codice} inviata al CEO per l'approvazione` });
    expect(await scadenza(p, 6)).toMatchObject({ ok: false, messaggio: expect.stringContaining("in attesa del CEO") });
  });

  it("il CEO cambia la data direttamente", async () => {
    const p = await preventivoDiA();
    come("ceo");
    expect(await scadenza(p, 90)).toMatchObject({ ok: true, messaggio: `Scadenza di ${p.codice} aggiornata` });
  });
});

describe("clienti (#61)", () => {
  it("il commerciale di riferimento cambia il telefono ma non la partita IVA", async () => {
    expect(cliente.responsabileId).toBe(persone.a.id);
    come("a");
    expect(await c.salvaAnagrafica(modulo({ id: cliente.id, nome: "Rossi Srl", email: "r@esempio.it", telefono: "055 2", indirizzo: "Via Roma 1", aggiornatoIl: versione(cliente) }))).toMatchObject({ ok: true });
    const aggiornato = await ilCliente();
    expect(await c.salvaDatiFiscali(modulo({ id: cliente.id, piva: "09876543217", sdi: "M5UXCR1", aggiornatoIl: versione(aggiornato) }))).toMatchObject({ ok: false });
    expect(await ilCliente()).toMatchObject({ telefono: "055 2", piva: "01234567897" });
    expect(await testiStorico()).toContain("Anagrafica modificata da M. Bianchi. Telefono: «055 1» → «055 2»");
  });

  it("un altro commerciale vede il cliente e aggiunge note, ma non cambia i dati", async () => {
    come("b");
    expect(await c.salvaAnagrafica(modulo({ id: cliente.id, nome: "Altro", email: "r@esempio.it", aggiornatoIl: versione(cliente) }))).toMatchObject({ ok: false });
    expect(await c.aggiungiNota(modulo({ id: cliente.id, nota: "Richiamato" }))).toMatchObject({ ok: true });
    expect((await ilCliente()).nome).toBe("Rossi Srl");
  });

  it("l'Amministrazione cambia lo SDI subito: A riceve la notifica e lo storico tiene prima e dopo", async () => {
    come("amm");
    expect(await c.salvaDatiFiscali(modulo({ id: cliente.id, piva: "01234567897", sdi: "KRRH6B9", aggiornatoIl: versione(cliente) }))).toMatchObject({ ok: true });
    expect((await ilCliente()).sdi).toBe("KRRH6B9");
    expect(await avvisiDi("a")).toEqual(["A. Conti ha cambiato SDI / PEC di Rossi Srl (CL-00001)"]);
    expect(await testiStorico()).toContain("Dati fiscali modificati da A. Conti. SDI / PEC: «M5UXCR1» → «KRRH6B9»");
  });

  it("cliente con ordini: la nuova partita IVA aspetta il CEO, poi viene salvata e chi l'ha chiesta riceve l'esito", async () => {
    await db.insert(ordini).values({ codice: "OC-1", clienteId: cliente.id, titolo: "PC" });
    come("amm");
    expect(await c.salvaDatiFiscali(modulo({ id: cliente.id, piva: "09876543217", sdi: "M5UXCR1", aggiornatoIl: versione(cliente) }))).toMatchObject({ ok: true, messaggio: "Partita IVA in attesa del CEO: il cliente ha già ordini" });
    expect((await ilCliente()).piva).toBe("01234567897");
    const [m] = await db.select().from(modificheFiscali);
    come("ceo");
    expect(await c.decidiModificaFiscale(modulo({ id: m.id, esito: "Approvata" }))).toMatchObject({ ok: true });
    expect((await ilCliente()).piva).toBe("09876543217");
    expect(await avvisiDi("amm")).toContain("Cambio di Partita IVA di Rossi Srl (CL-00001) approvato dal CEO");
    expect(await avvisiDi("a")).toContain("Cambio di Partita IVA di Rossi Srl (CL-00001) approvato dal CEO");
  });

  it("il CEO cambia il commerciale di riferimento", async () => {
    come("ceo");
    expect(await c.assegnaResponsabileCliente(modulo({ id: cliente.id, responsabileId: persone.b.id }))).toMatchObject({ ok: true });
    come("b");
    expect(await c.salvaAnagrafica(modulo({ id: cliente.id, nome: "Rossi Srl", email: "r@esempio.it", telefono: "055 3", aggiornatoIl: versione(cliente) }))).toMatchObject({ ok: true });
    come("a");
    const aggiornato = await ilCliente();
    expect(await c.salvaAnagrafica(modulo({ id: cliente.id, nome: "Rossi Srl", email: "r@esempio.it", telefono: "055 4", aggiornatoIl: versione(aggiornato) }))).toMatchObject({ ok: false });
  });
});
