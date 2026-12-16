import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, ddtRighe, movimenti, ordineRighe, ordini, preventivi, preventivoRighe } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const c = await import("./commerciale");
const { assegnaOrdine, generaDdt } = await import("./operativo");
const { generaDdtTrasferimento } = await import("./trasferimenti");

let db: DbProva;
let persone: Record<"comm" | "comm2" | "mag" | "tec" | "ceo", Persona>;
let pv: typeof preventivi.$inferSelect;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const righe = (preventivoId = pv.id) => db.select().from(preventivoRighe).where(eq(preventivoRighe.preventivoId, preventivoId)).orderBy(asc(preventivoRighe.id));
const CAVO = { descrizione: "Cavo HDMI 15 m su misura", genere: "prodotto", prezzo: "45.50", costo: "20", qty: 2, sconto: 0 };
const RETE = { descrizione: "Cablaggio di rete", genere: "servizio", prezzo: 300, costo: 120, qty: 1, sconto: 5 };
const aggiungi = (campi: Record<string, string | number>) => c.aggiungiVocePersonalizzata(modulo({ id: pv.id, ...campi }));
const ultimoPreventivo = async () => (await db.select().from(preventivi).orderBy(asc(preventivi.id))).at(-1)!;

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    comm2: await aggiungiPersona(db, "S. Verdi", "comm"),
    mag: await aggiungiPersona(db, "G. Russo", "mag"),
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
  };
  come("comm");
  await db.insert(articoli).values([
    { codice: "MOUSE", nome: "Mouse", tipo: "Periferica", costo: 10, prezzo: 20, qty: 5, soglia: 0 },
    { codice: "SRV", nome: "Assemblaggio", tipo: "Servizio", costo: 30, prezzo: 80 },
  ]);
  const [cliente] = await db
    .insert(clienti)
    .values({ codice: "CL-1", tipo: "Azienda", nome: "Alfa Srl", email: "a@prova.example", telefono: "055 1", indirizzo: "Via Roma 1", piva: "01234567897", sdi: "M5UXCR1", canale: "Telefono", responsabileId: persone.comm.id })
    .returning();
  [pv] = await db.insert(preventivi).values({ codice: "PV-T-1", clienteId: cliente.id, responsabileId: persone.comm.id, titolo: "Ufficio" }).returning();
}, 60_000);

describe("voce personalizzata nel preventivo", () => {
  it("si aggiunge con descrizione e prezzi scritti a mano, anche due volte uguale", async () => {
    expect(await aggiungi(CAVO)).toMatchObject({ ok: true, messaggio: "Voce «Cavo HDMI 15 m su misura» aggiunta" });
    expect(await aggiungi(RETE)).toMatchObject({ ok: true });
    expect(await aggiungi(CAVO)).toMatchObject({ ok: true });
    expect(await righe()).toMatchObject([
      { articoloCodice: null, descrizione: CAVO.descrizione, prezzo: 45.5, costo: 20, qty: 2, sconto: 0, servizio: false },
      { articoloCodice: null, descrizione: RETE.descrizione, prezzo: 300, sconto: 5, servizio: true },
      { articoloCodice: null, descrizione: CAVO.descrizione },
    ]);
  });

  it("rifiuta campi mancanti o fuori misura", async () => {
    for (const sbagliato of [{ descrizione: "  " }, { prezzo: -1 }, { costo: -1 }, { qty: 0 }, { sconto: 60 }, { genere: "altro" }]) {
      expect(await aggiungi({ ...CAVO, ...sbagliato })).toMatchObject({ ok: false });
    }
    expect(await righe()).toEqual([]);
  });

  it("la tocca solo chi segue il preventivo, e solo finché è modificabile", async () => {
    come("comm2");
    expect(await aggiungi(CAVO)).toMatchObject({ ok: false });
    come("comm");
    await db.update(preventivi).set({ stato: "Inviato" });
    expect(await aggiungi(CAVO)).toMatchObject({ ok: false });
    expect(await righe()).toEqual([]);
  });

  it("si corregge per intero; una voce del catalogo no", async () => {
    await aggiungi(CAVO);
    await c.aggiungiVoce(modulo({ id: pv.id, codice: "MOUSE" }));
    const [cavo, mouse] = await righe();
    const cambia = (r: typeof cavo) => c.modificaVocePersonalizzata(modulo({ id: pv.id, rigaId: r.id, aggiornatoIl: r.aggiornatoIl.toISOString(), ...RETE }));
    expect(await cambia(mouse)).toMatchObject({ ok: false, messaggio: "Questa voce viene dal catalogo: si cambiano solo quantità e sconto." });
    expect(await cambia(cavo)).toMatchObject({ ok: true });
    expect(await righe()).toMatchObject([{ descrizione: RETE.descrizione, prezzo: 300, servizio: true }, { articoloCodice: "MOUSE", prezzo: 20 }]);
    // seconda volta con la versione vecchia: qualcuno ha già salvato
    expect(await cambia(cavo)).toMatchObject({ ok: false });
  });

  it("lo sconto oltre soglia passa dal CEO come per le altre voci", async () => {
    await aggiungi({ ...CAVO, sconto: 12 });
    expect(await c.confermaPreventivo(modulo({ id: pv.id }))).toMatchObject({ ok: true, messaggio: "Sconto oltre soglia: inviato al CEO" });
  });

  it("si duplica uguale, anche aggiornando i prezzi al listino", async () => {
    await aggiungi(RETE);
    await c.aggiungiVoce(modulo({ id: pv.id, codice: "MOUSE" }));
    await db.update(articoli).set({ prezzo: 25 }).where(eq(articoli.codice, "MOUSE"));
    expect(await c.duplicaPreventivo(modulo({ id: pv.id, clienteId: pv.clienteId, titolo: "Copia", aggiornaPrezzi: 1 }))).toMatchObject({ ok: true });
    expect(await righe((await ultimoPreventivo()).id)).toMatchObject([
      { articoloCodice: null, descrizione: RETE.descrizione, prezzo: 300, costo: 120, sconto: 5, servizio: true },
      { articoloCodice: "MOUSE", prezzo: 25 },
    ]);
  });

  it("un modello la conserva per intero e la rimette nei nuovi preventivi", async () => {
    await aggiungi(RETE);
    await aggiungi(CAVO);
    expect(await c.salvaModello(modulo({ id: pv.id, nome: "Ufficio base", descrizione: "" }))).toMatchObject({ ok: true, messaggio: "Modello «Ufficio base» salvato con 2 voci" });
    expect(await c.creaPreventivo(modulo({ clienteId: pv.clienteId, modello: "m-1", titolo: "Dal modello" }))).toMatchObject({ ok: true });
    expect(await righe((await ultimoPreventivo()).id)).toMatchObject([
      { articoloCodice: null, descrizione: RETE.descrizione, prezzo: 300, costo: 120, sconto: 5, servizio: true },
      { articoloCodice: null, descrizione: CAVO.descrizione, prezzo: 45.5, costo: 20, qty: 2, servizio: false },
    ]);
  });
});

describe("voce personalizzata nell'ordine", () => {
  const ordinePronto = async (conMouse = true) => {
    await aggiungi(CAVO);
    await aggiungi(RETE);
    await c.aggiungiVoce(modulo({ id: pv.id, codice: "SRV" }));
    if (conMouse) await c.aggiungiVoce(modulo({ id: pv.id, codice: "MOUSE" }));
    await db.update(preventivi).set({ stato: "Inviato" });
    expect(await c.accettaPreventivo(modulo({ id: pv.id }))).toMatchObject({ ok: true });
    const [o] = await db.select().from(ordini);
    return o;
  };

  it("arriva all'ordine, non scarica il magazzino e sul DDT ci va solo se è un prodotto", async () => {
    const o = await ordinePronto();
    expect((await db.select().from(ordineRighe).orderBy(asc(ordineRighe.id))).map((r) => [r.articoloCodice, r.descrizione, r.qty, r.servizio])).toEqual([
      [null, CAVO.descrizione, 2, false],
      [null, RETE.descrizione, 1, true],
      ["SRV", "Assemblaggio", 1, false],
      ["MOUSE", "Mouse", 1, false],
    ]);

    come("mag");
    expect(await assegnaOrdine(modulo({ id: o.id, tecnicoId: persone.tec.id }))).toMatchObject({ ok: true });
    expect((await db.select().from(movimenti)).map((m) => [m.articoloCodice, m.delta])).toEqual([["MOUSE", -1]]);
    expect(await generaDdt(modulo({ id: o.id, colli: 1, peso: 1 }))).toMatchObject({ ok: true });
    expect((await db.select().from(ddtRighe).orderBy(asc(ddtRighe.id))).map((r) => [r.descrizione, r.qty])).toEqual([
      [CAVO.descrizione, 2],
      ["Mouse", 1],
    ]);
  });

  it("senza articoli di magazzino non c'è niente da trasferire a un negozio", async () => {
    const o = await ordinePronto(false);
    come("mag");
    expect(await generaDdtTrasferimento(modulo({ a: "NEG-PO", ordine: o.codice, qty: 1, colli: 1, peso: 1 }))).toMatchObject({ ok: false, messaggio: "L'ordine non contiene articoli di magazzino: non c'è niente da trasferire." });
  });
});
