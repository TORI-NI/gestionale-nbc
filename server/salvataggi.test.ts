import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, notifiche, ordineRighe, ordini, preventivi, preventivoRighe, salvataggiFermati, staff, trattative } from "@/db/schema";
import { aggiungiGiorni, oggi } from "@/lib/formato";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// #62: due persone aprono la stessa scheda e salvano una dopo l'altra.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { aggiungiVoce, creaPreventivo, salvaAnagrafica, salvaScadenza, salvaVoce, spostaTrattativa } = await import("./commerciale");
const { modificaArticolo, salvaNoteTecniche, salvaSeriali } = await import("./operativo");
const { assegnaResponsabileTrattativa } = await import("./responsabile-trattativa");
const { SCHEDA_CAMBIATA } = await import("./esegui");
const { impostaDelegaSalvataggi, rispondiSalvataggio } = await import("./salvataggi");

let db: DbProva;
let persone: Record<"ceo" | "amm" | "comm" | "comm2" | "mag" | "mag2" | "tec", Persona>;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
/** Il valore che la pagina mette nel campo nascosto quando si apre la scheda. */
const versione = (riga: { aggiornatoIl: Date }) => riga.aggiornatoIl.toISOString();
const avvisiDi = async (chi: keyof typeof persone) => (await db.select().from(notifiche).where(eq(notifiche.staffId, persone[chi].id))).map((n) => ({ testo: n.testo, href: n.href }));
const fermati = () => db.select().from(salvataggiFermati).orderBy(salvataggiFermati.id);
const rifiutato = { ok: false, messaggio: SCHEDA_CAMBIATA };

const anagrafica = { nome: "Rossi Srl", email: "info@rossi.example", telefono: "055 111111", indirizzo: "Via Roma 1, Firenze", piva: "01234567897", sdi: "M5UXCR1" };

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    ceo: await aggiungiPersona(db, "A. Neri", "ceo"),
    amm: await aggiungiPersona(db, "P. Gialli", "amm"),
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    comm2: await aggiungiPersona(db, "S. Verdi", "comm"),
    mag: await aggiungiPersona(db, "G. Russo", "mag"),
    mag2: await aggiungiPersona(db, "F. Conti", "mag"),
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
  };
  await db.insert(clienti).values({ codice: "CL-00012", tipo: "Azienda", ...anagrafica, responsabileId: persone.comm.id });
  come("comm");
}, 60_000);

const ilCliente = async () => (await db.select().from(clienti))[0];

describe("salvataggi contemporanei sulla scheda cliente (#62)", () => {
  it("il secondo salvataggio sulla stessa versione viene fermato e i dati del primo restano", async () => {
    const aperta = await ilCliente(); // entrambi aprono la scheda adesso

    come("comm");
    const primo = await salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, telefono: "333 2222222", aggiornatoIl: versione(aperta), cambiati: "telefono" }));
    expect(primo).toMatchObject({ ok: true });

    come("ceo");
    const secondo = await salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, indirizzo: "Via Po 9, Torino", aggiornatoIl: versione(aperta), cambiati: "indirizzo" }));
    expect(secondo).toMatchObject(rifiutato);
    expect(secondo.link).toEqual({ href: "/clienti/CL-00012", testo: "Ricarica" });

    const ora = await ilCliente();
    expect(ora).toMatchObject({ telefono: "333 2222222", indirizzo: "Via Roma 1, Firenze", aggiornatoDaId: persone.comm.id });
    expect(ora.aggiornatoIl.getTime()).toBeGreaterThan(aperta.aggiornatoIl.getTime());
  });

  it("solo CEO e Amministrazione ricevono un avviso, con scheda, chi ha salvato prima, chi dopo e i campi", async () => {
    const aperta = await ilCliente();
    come("comm");
    await salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, telefono: "333 2222222", aggiornatoIl: versione(aperta) }));
    come("comm");
    await salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, indirizzo: "Via Po 9, Torino", aggiornatoIl: versione(aperta), cambiati: "indirizzo" }));

    const [avvisoCeo] = await avvisiDi("ceo");
    const [avvisoAmm] = await avvisiDi("amm");
    for (const avviso of [avvisoCeo, avvisoAmm]) {
      expect(avviso.href).toMatch(/^\/hr\?tab=salvataggi#salvataggio-\d+$/);
      expect(avviso.testo).toMatch(
        /^Salvataggio fermato su Cliente CL-00012 Rossi Srl: M\. Bianchi aveva già salvato \(\d\d\/\d\d \d\d:\d\d\), M\. Bianchi ha provato a salvare dopo \(\d\d\/\d\d \d\d:\d\d\) cambiando indirizzo\.$/,
      );
    }
    for (const chi of ["comm", "comm2", "mag", "mag2", "tec"] as const) expect(await avvisiDi(chi)).toEqual([]);
    expect(await fermati()).toMatchObject([
      { scheda: "Cliente CL-00012 Rossi Srl", href: "/clienti/CL-00012", primoId: persone.comm.id, secondoId: persone.comm.id, campi: "indirizzo", gestitoIl: null },
    ]);
  });

  it("dopo aver ricaricato la scheda la modifica si salva", async () => {
    const aperta = await ilCliente();
    come("comm");
    await salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, telefono: "333 2222222", aggiornatoIl: versione(aperta) }));
    come("ceo");
    expect(await salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, indirizzo: "Via Po 9", aggiornatoIl: versione(aperta) }))).toMatchObject(rifiutato);

    const ricaricata = await ilCliente();
    expect(await salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, telefono: ricaricata.telefono, indirizzo: "Via Po 9, Torino", aggiornatoIl: versione(ricaricata) }))).toMatchObject({ ok: true });
    expect(await ilCliente()).toMatchObject({ telefono: "333 2222222", indirizzo: "Via Po 9, Torino", aggiornatoDaId: persone.ceo.id });
  });

  it("senza la versione letta all'apertura non si salva", async () => {
    const c = await ilCliente();
    const r = await salvaAnagrafica(modulo({ ...anagrafica, id: c.id, telefono: "333" }));
    expect(r).toMatchObject({ ok: false, messaggio: "La pagina non è aggiornata: ricaricala e ripeti la modifica." });
    expect((await ilCliente()).telefono).toBe("055 111111");
  });

  it("due salvataggi davvero simultanei: ne passa uno solo", async () => {
    const aperta = await ilCliente();
    come("comm");
    const [a, b] = await Promise.all([
      salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, telefono: "A", aggiornatoIl: versione(aperta) })),
      salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, telefono: "B", aggiornatoIl: versione(aperta) })),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect((await ilCliente()).telefono).toBe(a.ok ? "A" : "B");
  });
});

describe("la stessa regola su preventivi, trattative, ordini e articoli (#62)", () => {
  it("preventivo: voce (quantità/sconto) e scadenza", async () => {
    await db.insert(articoli).values({ codice: "MOUSE", nome: "Mouse", tipo: "Periferica", costo: 10, prezzo: 20, qty: 5 });
    const c = await ilCliente();
    await creaPreventivo(modulo({ clienteId: c.id, modello: "vuoto", titolo: "Prova" }));
    const [p] = await db.select().from(preventivi);
    await aggiungiVoce(modulo({ id: p.id, codice: "MOUSE" }));
    const [r] = await db.select().from(preventivoRighe);

    come("comm");
    expect(await salvaVoce(modulo({ id: p.id, rigaId: r.id, qty: 3, aggiornatoIl: versione(r), cambiati: "qty" }))).toMatchObject({ ok: true });
    come("ceo");
    expect(await salvaVoce(modulo({ id: p.id, rigaId: r.id, sconto: 5, aggiornatoIl: versione(r), cambiati: "sconto" }))).toMatchObject(rifiutato);
    expect((await db.select().from(preventivoRighe))[0]).toMatchObject({ qty: 3, sconto: 0 });
    expect((await fermati())[0]).toMatchObject({ href: `/preventivi/${p.codice}` });
    expect((await avvisiDi("amm"))[0].testo).toContain(`Preventivo ${p.codice}: M. Bianchi aveva già salvato`);
    expect((await avvisiDi("amm"))[0].testo).toContain("cambiando sconto.");

    const scadenza = { id: p.id, promemoriaGiorni: 3, priorita: "Media", notaScadenza: "", aggiornatoIl: versione(p) };
    come("comm");
    expect(await salvaScadenza(modulo({ ...scadenza, scadenza: aggiungiGiorni(oggi(), 10) }))).toMatchObject({ ok: true });
    come("ceo");
    expect(await salvaScadenza(modulo({ ...scadenza, scadenza: aggiungiGiorni(oggi(), 11) }))).toMatchObject(rifiutato);
    expect((await db.select().from(preventivi))[0].scadenza).toBe(aggiungiGiorni(oggi(), 10));
  });

  it("trattativa: fase e responsabile", async () => {
    const c = await ilCliente();
    const [t] = await db.insert(trattative).values({ clienteId: c.id, titolo: "Rinnovo PC", responsabileId: persone.comm.id }).returning();

    come("comm");
    expect(await spostaTrattativa(modulo({ id: t.id, fase: "valutazione", aggiornatoIl: versione(t), cambiati: "fase" }))).toMatchObject({ ok: true });
    come("ceo");
    expect(await spostaTrattativa(modulo({ id: t.id, fase: "persa", aggiornatoIl: versione(t), cambiati: "fase" }))).toMatchObject(rifiutato);
    expect(await assegnaResponsabileTrattativa(modulo({ id: t.id, responsabileId: persone.comm2.id, aggiornatoIl: versione(t) }))).toMatchObject(rifiutato);
    expect((await db.select().from(trattative))[0]).toMatchObject({ fase: "valutazione", responsabileId: persone.comm.id });
    // il CEO ha provato a salvare: l'avviso arriva all'Amministrazione
    expect((await avvisiDi("amm"))[0].testo).toContain("Trattativa «Rinnovo PC»: M. Bianchi aveva già salvato");
  });

  it("ordine: note di lavorazione e seriali", async () => {
    await db.insert(articoli).values({ codice: "SSD", nome: "SSD 1TB", tipo: "Componente", costo: 50, prezzo: 90, qty: 5 });
    const c = await ilCliente();
    const [o] = await db.insert(ordini).values({ codice: "OC-410", clienteId: c.id, titolo: "PC ufficio", tecnicoId: persone.tec.id }).returning();
    const [r] = await db.insert(ordineRighe).values({ ordineId: o.id, articoloCodice: "SSD", descrizione: "SSD 1TB", qty: 1 }).returning();

    come("tec");
    expect(await salvaNoteTecniche(modulo({ id: o.id, note: "BIOS aggiornato", aggiornatoIl: versione(o) }))).toMatchObject({ ok: true });
    come("mag");
    expect(await salvaNoteTecniche(modulo({ id: o.id, note: "Imballare con cura", aggiornatoIl: versione(o) }))).toMatchObject(rifiutato);
    expect((await db.select().from(ordini))[0].noteTecniche).toBe("BIOS aggiornato");

    come("tec");
    expect(await salvaSeriali(modulo({ id: o.id, rigaId: r.id, seriali: "SN-1", aggiornatoIl: versione(r) }))).toMatchObject({ ok: true });
    come("mag");
    expect(await salvaSeriali(modulo({ id: o.id, rigaId: r.id, seriali: "SN-2", aggiornatoIl: versione(r) }))).toMatchObject(rifiutato);
    expect((await db.select().from(ordineRighe))[0].seriali).toBe("SN-1");
    expect((await fermati()).map((f) => f.href)).toEqual(["/ordini/OC-410", "/ordini/OC-410"]);
  });

  it("articolo di magazzino", async () => {
    const [a] = await db.insert(articoli).values({ codice: "MON-27", nome: "Monitor 27", tipo: "Periferica", costo: 100, prezzo: 180, qty: 2 }).returning();
    const dati = { codice: "MON-27", nome: "Monitor 27", tipo: "Periferica", costo: 100, prezzo: 180, soglia: 0, aggiornatoIl: versione(a) };

    come("mag");
    expect(await modificaArticolo(modulo({ ...dati, prezzo: 199 }))).toMatchObject({ ok: true });
    come("mag2");
    expect(await modificaArticolo(modulo({ ...dati, soglia: 3, cambiati: "soglia" }))).toMatchObject(rifiutato);
    expect((await db.select().from(articoli))[0]).toMatchObject({ prezzo: 199, soglia: 0 });
    expect((await fermati())[0]).toMatchObject({ href: "/inventario/MON-27" });
    expect((await avvisiDi("ceo"))[0].testo).toContain("Articolo MON-27 Monitor 27: G. Russo aveva già salvato");
    expect((await avvisiDi("ceo"))[0].testo).toContain("F. Conti ha provato a salvare dopo");
  });
});

describe("risposta al salvataggio fermato (#62)", () => {
  /** Comm salva, l'Amministrazione viene fermata: resta un avviso da gestire. */
  async function unFermato() {
    const aperta = await ilCliente();
    come("comm");
    await salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, telefono: "333 2222222", aggiornatoIl: versione(aperta) }));
    come("amm");
    await salvaAnagrafica(modulo({ ...anagrafica, id: aperta.id, indirizzo: "Via Po 9", aggiornatoIl: versione(aperta) }));
    return (await fermati())[0];
  }

  it("il CEO risponde: i due colleghi ricevono il messaggio e l'avviso risulta gestito", async () => {
    const f = await unFermato();
    come("ceo");
    expect(await rispondiSalvataggio(modulo({ id: f.id, risposta: "Tenuto il telefono nuovo, reinserisci l'indirizzo" }))).toMatchObject({ ok: true });
    expect((await fermati())[0]).toMatchObject({ risposta: "Tenuto il telefono nuovo, reinserisci l'indirizzo", gestitoDaId: persone.ceo.id });
    for (const chi of ["comm", "amm"] as const) {
      expect(await avvisiDi(chi)).toEqual([{ testo: "A. Neri su Cliente CL-00012 Rossi Srl: Tenuto il telefono nuovo, reinserisci l'indirizzo", href: "/clienti/CL-00012" }]);
    }
    // già gestito: una seconda risposta non passa
    expect(await rispondiSalvataggio(modulo({ id: f.id, risposta: "Altro" }))).toMatchObject({ ok: false });
  });

  it("l'Amministrazione risponde solo con la delega del CEO", async () => {
    const f = await unFermato();
    come("amm");
    expect(await rispondiSalvataggio(modulo({ id: f.id, risposta: "Ok" }))).toMatchObject({ ok: false, messaggio: "Solo il CEO, o chi ha la sua delega, può rispondere." });
    expect(await impostaDelegaSalvataggi(modulo({ id: persone.amm.id, delega: "true" }))).toMatchObject({ ok: false });

    come("ceo");
    expect(await impostaDelegaSalvataggi(modulo({ id: persone.comm.id, delega: "true" }))).toMatchObject({ ok: false });
    expect(await impostaDelegaSalvataggi(modulo({ id: persone.amm.id, delega: "true" }))).toMatchObject({ ok: true });

    persone.amm = (await db.select().from(staff).where(eq(staff.id, persone.amm.id)))[0];
    come("amm");
    expect(await rispondiSalvataggio(modulo({ id: f.id, risposta: "Ok" }))).toMatchObject({ ok: true });
    expect((await fermati())[0].gestitoDaId).toBe(persone.amm.id);
  });

  it("i colleghi non possono rispondere", async () => {
    const f = await unFermato();
    come("comm2");
    expect(await rispondiSalvataggio(modulo({ id: f.id, risposta: "Ok" }))).toMatchObject({ ok: false });
    expect((await fermati())[0].gestitoIl).toBeNull();
  });
});
