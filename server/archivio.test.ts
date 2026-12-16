import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, eventi, logAttivita, movimenti, notifiche, ordini, preventivi, preventivoRighe, richiesteEliminazione, storico, trattative } from "@/db/schema";
import { MOTIVI_ARCHIVIO, type TipoScheda } from "@/lib/dominio";
import { oggi } from "@/lib/formato";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// Archiviazione ed eliminazione delle schede. Le azioni girano davvero su un Postgres in memoria.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ auth: () => ({}) }));

const { annullaEliminazione, archiviaScheda, decidiEliminazione, eliminaScheda, ripristinaScheda } = await import("./archivio");
const { aggiungiVoce, creaPreventivo, creaTrattativa, duplicaPreventivo, modificaTrattativa, spostaTrattativa } = await import("./commerciale");
const { modificaEvento } = await import("./aziendale");
const { concludiEliminazioni, eliminazioniAperte } = await import("./eliminazioni");

let db: DbProva;
let persone: Record<"ceo" | "amm" | "comm" | "comm2" | "mag" | "tec", Persona>;
let cliente: typeof clienti.$inferSelect;
let trattativa: typeof trattative.$inferSelect;
let preventivo: typeof preventivi.$inferSelect;
let evento: typeof eventi.$inferSelect;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const archivia = (tipo: TipoScheda, id: string | number, motivo = MOTIVI_ARCHIVIO[tipo][0], dettagli = "") => archiviaScheda(modulo({ tipo, id, motivo, dettagli }));
const ripristina = (tipo: string, id: string | number) => ripristinaScheda(modulo({ tipo, id }));
const elimina = (tipo: string, id: string | number, motivo = "Doppione") => eliminaScheda(modulo({ tipo, id, motivo }));
const decidi = async (esito: "Approvata" | "Rifiutata", commento = "") => decidiEliminazione(modulo({ id: (await richieste()).at(-1)!.id, esito, commento }));
/** Fa passare il mese di ripensamento e apre una pagina qualsiasi. */
const passaUnMese = async () => {
  await db.update(richiesteEliminazione).set({ eseguiIl: new Date(Date.now() - 1000) }).where(eq(richiesteEliminazione.stato, "Programmata"));
  await concludiEliminazioni();
};
const annulla = async () => annullaEliminazione(modulo({ id: (await richieste()).at(-1)!.id }));
const richieste = () => db.select().from(richiesteEliminazione).orderBy(richiesteEliminazione.id);
const avvisiDi = async (chi: keyof typeof persone) => (await db.select().from(notifiche).where(eq(notifiche.staffId, persone[chi].id))).map((n) => n.testo);
const ultimoLog = async () => (await db.select().from(logAttivita).orderBy(logAttivita.id)).at(-1)!.azione;
const NON_TUA = { ok: false, messaggio: "Questa scheda non è affidata a te: non puoi archiviarla né eliminarla." };

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    ceo: await aggiungiPersona(db, "A. Neri", "ceo"),
    amm: await aggiungiPersona(db, "P. Gialli", "amm"),
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    comm2: await aggiungiPersona(db, "S. Verdi", "comm"),
    mag: await aggiungiPersona(db, "G. Russo", "mag"),
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
  };
  const responsabileId = persone.comm.id;
  [cliente] = await db.insert(clienti).values({ codice: "CL-1", tipo: "Azienda", nome: "Rossi Srl", email: "r@prova.example", responsabileId }).returning();
  [trattativa] = await db.insert(trattative).values({ clienteId: cliente.id, titolo: "Workstation", valore: 2500, responsabileId }).returning();
  [preventivo] = await db.insert(preventivi).values({ codice: "PV-1", clienteId: cliente.id, responsabileId, titolo: "Prova" }).returning();
  [evento] = await db.insert(eventi).values({ titolo: "Consegna", tipo: "Consegna", data: oggi(), ora: "10:00", staffId: persone.tec.id, clienteId: cliente.id }).returning();
  await db.insert(articoli).values({ codice: "MOUSE", nome: "Mouse", tipo: "Periferica", costo: 10, prezzo: 20, qty: 0, soglia: 0 });
  come("comm");
}, 60_000);

const laTrattativa = async () => (await db.select().from(trattative).where(eq(trattative.id, trattativa.id)))[0];
const ilPreventivo = async () => (await db.select().from(preventivi).where(eq(preventivi.id, preventivo.id)))[0];
const ilCliente = async () => (await db.select().from(clienti).where(eq(clienti.id, cliente.id)))[0];

describe("archiviare e ripristinare", () => {
  it("chi segue la trattativa la archivia e la ripristina; resta scritto chi e quando", async () => {
    expect(await archivia("Trattativa", trattativa.id)).toMatchObject({ ok: true, messaggio: "Trattativa «Workstation» archiviata. Motivo: Il cliente non risponde" });
    expect(await laTrattativa()).toMatchObject({ archiviatoDaId: persone.comm.id, archiviatoIl: expect.any(Date), motivoArchivio: "Il cliente non risponde" });
    expect(await ultimoLog()).toBe("Trattativa «Workstation» archiviata. Motivo: Il cliente non risponde");
    expect(await archivia("Trattativa", trattativa.id)).toMatchObject({ ok: false });
    expect(await ripristina("Trattativa", trattativa.id)).toMatchObject({ ok: true });
    expect(await laTrattativa()).toMatchObject({ archiviatoDaId: null, archiviatoIl: null, motivoArchivio: "" });
    expect(await ripristina("Trattativa", trattativa.id)).toMatchObject({ ok: false });
  });

  it("il motivo va scelto dall'elenco di quel tipo; con «Altro» va spiegato", async () => {
    expect(await archiviaScheda(modulo({ tipo: "Trattativa", id: trattativa.id }))).toMatchObject({ ok: false, messaggio: "Motivo: campo obbligatorio" });
    expect(await archivia("Trattativa", trattativa.id, "Fuori produzione")).toMatchObject({ ok: false, messaggio: "Scegli il motivo dall'elenco." });
    expect(await archivia("Trattativa", trattativa.id, "Altro", " ")).toMatchObject({ ok: false, messaggio: "Con «Altro» spiega il motivo nei dettagli." });
    expect((await laTrattativa()).archiviatoIl).toBeNull();
    expect(await archivia("Trattativa", trattativa.id, "Altro", "Budget tagliato")).toMatchObject({ ok: true });
    expect((await laTrattativa()).motivoArchivio).toBe("Altro: Budget tagliato");
  });

  it("chi non è autorizzato non archivia, non ripristina e non chiede di eliminare", async () => {
    const casi = [
      ["comm2", "Cliente", cliente.id],
      ["comm2", "Trattativa", trattativa.id],
      ["comm2", "Preventivo", preventivo.id],
      ["mag", "Evento", evento.id],
      ["comm", "Articolo", "MOUSE"],
      ["tec", "Articolo", "MOUSE"],
      ["amm", "Articolo", "MOUSE"],
    ] as const;
    for (const [chi, tipo, id] of casi) {
      come(chi);
      expect(await archivia(tipo, id), `${chi} ${tipo}`).toMatchObject(NON_TUA);
      expect(await ripristina(tipo, id), `${chi} ${tipo}`).toMatchObject(NON_TUA);
      expect(await elimina(tipo, id), `${chi} ${tipo}`).toMatchObject(NON_TUA);
    }
    expect(await richieste()).toHaveLength(0);
  });

  it("rifiuta un tipo sconosciuto e una scheda che non esiste", async () => {
    expect(await archiviaScheda(modulo({ tipo: "Ordine", id: 1, motivo: "Doppione" }))).toMatchObject({ ok: false });
    expect(await archivia("Trattativa", 9999)).toMatchObject({ ok: false });
    expect(await archivia("Trattativa", "1 or 1=1")).toMatchObject({ ok: false });
  });

  it("una trattativa o un evento in archivio non si modifica", async () => {
    await archivia("Trattativa", trattativa.id);
    const t = await laTrattativa();
    expect(await spostaTrattativa(modulo({ id: t.id, fase: "persa", aggiornatoIl: t.aggiornatoIl.toISOString() }))).toMatchObject({ ok: false, messaggio: "La trattativa è archiviata: ripristinala prima di modificarla." });
    come("tec");
    await archivia("Evento", evento.id);
    expect(await modificaEvento(modulo({ id: evento.id, titolo: "Altro", tipo: "Consegna", data: oggi(), ora: "11:00" }))).toMatchObject({ ok: false });
  });

  it("un preventivo in archivio non si modifica; uno che aspetta il CEO non si archivia", async () => {
    await db.update(preventivi).set({ stato: "In approvazione CEO" });
    expect(await archivia("Preventivo", preventivo.id)).toMatchObject({ ok: false, messaggio: "Il preventivo PV-1 aspetta la decisione del CEO: si può archiviare dopo." });
    await db.update(preventivi).set({ stato: "Bozza" });
    expect(await archivia("Preventivo", preventivo.id)).toMatchObject({ ok: true });
    expect(await aggiungiVoce(modulo({ id: preventivo.id, codice: "MOUSE" }))).toMatchObject({ ok: false, messaggio: "Il preventivo PV-1 è archiviato: ripristinalo prima di modificarlo." });
    expect((await db.select().from(storico)).map((s) => s.testo)).toContain("Archiviato da M. Bianchi. Motivo: Sostituito da un nuovo preventivo");
  });

  it("un cliente si archivia solo senza pratiche aperte, poi non riceve trattative né preventivi", async () => {
    expect((await archivia("Cliente", cliente.id)).messaggio).toContain("Rossi Srl ha ancora pratiche aperte: trattativa «Workstation»");
    // archiviarla non basta: ripristinandola tornerebbe aperta
    await archivia("Trattativa", trattativa.id);
    expect(await archivia("Cliente", cliente.id)).toMatchObject({ ok: false });
    await db.update(trattative).set({ fase: "persa" });
    expect(await archivia("Cliente", cliente.id)).toMatchObject({ ok: true, messaggio: "Cliente CL-1 Rossi Srl archiviato. Motivo: Non compra più" });

    const chiuso = { ok: false, messaggio: "Il cliente Rossi Srl (CL-1) è archiviato: ripristinalo per aprire nuove trattative o preventivi." };
    expect(await creaTrattativa(modulo({ clienteId: cliente.id, titolo: "Nuova", valore: 1, prossimaAzione: "", entro: "" }))).toMatchObject(chiuso);
    expect(await creaPreventivo(modulo({ clienteId: cliente.id, modello: "vuoto", titolo: "Nuovo" }))).toMatchObject(chiuso);
    expect(await duplicaPreventivo(modulo({ id: preventivo.id, clienteId: cliente.id, titolo: "Copia" }))).toMatchObject(chiuso);
  });
});

describe("eliminare passa dal CEO", () => {
  it("la richiesta non elimina niente: avvisa il CEO, non si ripete, e serve un motivo", async () => {
    expect(await elimina("Trattativa", trattativa.id, " ")).toMatchObject({ ok: false });
    expect(await elimina("Trattativa", trattativa.id)).toMatchObject({ ok: true, messaggio: "Richiesta di eliminazione inviata al CEO: Trattativa «Workstation»" });
    expect(await laTrattativa()).toBeDefined();
    expect(await avvisiDi("ceo")).toEqual(["M. Bianchi chiede di eliminare: Trattativa «Workstation»"]);
    expect(await elimina("Trattativa", trattativa.id)).toMatchObject({ ok: false });
    expect(await richieste()).toMatchObject([{ tipo: "Trattativa", stato: "In attesa CEO", motivo: "Doppione", richiedenteId: persone.comm.id }]);
    expect((await eliminazioniAperte("Trattativa")).get(String(trattativa.id))?.richiedente.nome).toBe("M. Bianchi");
    expect((await eliminazioniAperte("Evento")).size).toBe(0);
  });

  it("nessuno tranne il CEO decide", async () => {
    await elimina("Trattativa", trattativa.id);
    for (const chi of ["comm", "amm", "mag", "tec"] as const) {
      come(chi);
      expect(await decidi("Approvata")).toMatchObject({ ok: false });
    }
    expect(await laTrattativa()).toBeDefined();
  });

  it("il CEO approva: la scheda va in archivio e sparisce solo dopo un mese; chi l'ha chiesto lo sa", async () => {
    await elimina("Trattativa", trattativa.id);
    come("ceo");
    expect((await decidi("Approvata")).messaggio).toMatch(/^Eliminazione approvata: Trattativa «Workstation»\. Si elimina il \d\d\/\d\d\/\d{4}, fino ad allora si può annullare\.$/);
    expect(await laTrattativa()).toMatchObject({ archiviatoIl: expect.any(Date), motivoArchivio: "In eliminazione: Doppione" });
    expect((await richieste())[0]).toMatchObject({ stato: "Programmata", richiedenteId: persone.comm.id, decisoDaId: persone.ceo.id });
    const [avviso] = await db.select().from(notifiche).where(eq(notifiche.staffId, persone.comm.id));
    expect(avviso.testo).toMatch(/il CEO ha approvato l'eliminazione\. Si elimina il/);
    expect(avviso.href).toBe("/trattative?tab=archiviate");
    expect(await decidi("Approvata")).toMatchObject({ ok: false, messaggio: "La richiesta è già «Programmata»: ricarica la pagina." });

    await concludiEliminazioni();
    expect(await laTrattativa()).toBeDefined();
    await passaUnMese();
    expect(await laTrattativa()).toBeUndefined();
    expect((await db.select().from(storico)).map((s) => s.testo)).toEqual(["Trattativa «Workstation» eliminata dal CEO A. Neri. Motivo: Doppione"]);
    expect((await db.select().from(logAttivita)).at(-1)).toMatchObject({ nome: "A. Neri", azione: "Eliminazione programmata conclusa: Trattativa «Workstation»" });
  });

  it("il CEO annulla un'eliminazione già approvata: la scheda torna e chi l'aveva chiesta lo sa", async () => {
    await elimina("Trattativa", trattativa.id);
    come("ceo");
    await decidi("Approvata");
    expect(await annulla()).toMatchObject({ ok: true });
    expect((await laTrattativa()).archiviatoIl).toBeNull();
    const avvisi = await db.select().from(notifiche).where(eq(notifiche.staffId, persone.comm.id)).orderBy(notifiche.id);
    expect(avvisi.at(-1)).toMatchObject({ testo: "Trattativa «Workstation»: il CEO ha annullato l'eliminazione", href: "/trattative" });
    await passaUnMese();
    expect(await laTrattativa()).toBeDefined();
  });

  it("una richiesta su una scheda che non c'è più si chiude e basta", async () => {
    await elimina("Trattativa", trattativa.id);
    await db.delete(trattative);
    come("ceo");
    expect(await decidi("Approvata")).toMatchObject({ ok: true, messaggio: "Trattativa «Workstation»: non c'è più, richiesta chiusa" });
    expect((await richieste())[0].stato).toBe("Approvata");
  });

  it("il CEO rifiuta solo con un commento, e la scheda resta", async () => {
    await elimina("Preventivo", preventivo.id);
    come("ceo");
    expect(await decidi("Rifiutata")).toMatchObject({ ok: false });
    expect(await decidi("Rifiutata", "Serve ancora")).toMatchObject({ ok: true });
    expect(await ilPreventivo()).toBeDefined();
    expect(await avvisiDi("comm")).toEqual(["Preventivo PV-1: il CEO ha rifiutato l'eliminazione: Serve ancora"]);
    come("comm"); // dopo un rifiuto si può chiedere di nuovo
    expect(await elimina("Preventivo", preventivo.id)).toMatchObject({ ok: true });
  });

  it("un preventivo si elimina con le sue righe; se ha generato un ordine no, neanche all'approvazione", async () => {
    await db.insert(preventivoRighe).values({ preventivoId: preventivo.id, articoloCodice: "MOUSE", descrizione: "Mouse", prezzo: 20, costo: 10, qty: 1, sconto: 0 });
    expect(await elimina("Preventivo", preventivo.id)).toMatchObject({ ok: true });
    const [ordine] = await db.insert(ordini).values({ codice: "OR-1", clienteId: cliente.id, preventivoId: preventivo.id, titolo: "Prova" }).returning();
    come("ceo");
    expect((await decidi("Approvata")).messaggio).toBe("Preventivo PV-1 non si può eliminare: ha ancora l'ordine OR-1. Puoi archiviarlo.");
    expect((await richieste())[0].stato).toBe("In attesa CEO");
    await db.delete(ordini).where(eq(ordini.id, ordine.id));
    expect(await decidi("Approvata")).toMatchObject({ ok: true });
    await passaUnMese();
    expect(await ilPreventivo()).toBeUndefined();
    expect(await db.select().from(preventivoRighe)).toHaveLength(0);
  });

  it("il CEO non programma da sé ciò che un altro ha già chiesto: decide la richiesta", async () => {
    await elimina("Trattativa", trattativa.id);
    come("ceo");
    expect((await elimina("Trattativa", trattativa.id)).messaggio).toContain("decidila in Validazioni");
    expect(await richieste()).toHaveLength(1);
  });

  it("un cliente si elimina solo se non ha niente di collegato; gli appuntamenti restano", async () => {
    come("ceo");
    expect((await elimina("Cliente", cliente.id)).messaggio).toBe("Cliente CL-1 Rossi Srl non si può eliminare: ha ancora 1 trattativa, 1 preventivo. Puoi archiviarlo.");
    await elimina("Trattativa", trattativa.id);
    await elimina("Preventivo", preventivo.id);
    expect(await elimina("Cliente", cliente.id)).toMatchObject({ ok: false }); // ci sono ancora: si possono ripristinare
    await passaUnMese();
    expect(await elimina("Cliente", cliente.id)).toMatchObject({ ok: true });
    await passaUnMese();
    expect(await ilCliente()).toBeUndefined();
    expect(await db.select().from(eventi)).toMatchObject([{ titolo: "Consegna", clienteId: null }]);
  });

  it("il magazziniere chiede di eliminare un articolo; con merce o documenti collegati si può solo archiviare", async () => {
    come("mag");
    await db.insert(movimenti).values([
      { articoloCodice: "MOUSE", delta: 2, causale: "Giacenza iniziale", staffId: persone.mag.id },
      { articoloCodice: "MOUSE", delta: -2, causale: "Rettifica manuale: caricato per errore", staffId: persone.mag.id },
    ]);
    await db.update(articoli).set({ qty: 1 });
    expect((await elimina("Articolo", "MOUSE")).messaggio).toBe("Articolo MOUSE Mouse non si può eliminare: ha ancora 1 pz in magazzino. Puoi archiviarlo.");
    await db.update(articoli).set({ qty: 0 });
    expect(await elimina("Articolo", "MOUSE")).toMatchObject({ ok: true });

    await db.insert(movimenti).values({ articoloCodice: "MOUSE", delta: 1, causale: "Carico fornitore", staffId: persone.mag.id });
    come("ceo");
    expect((await decidi("Approvata")).messaggio).toContain("1 movimento di merce");
    await db.delete(movimenti).where(eq(movimenti.causale, "Carico fornitore"));
    expect(await decidi("Approvata")).toMatchObject({ ok: true });
    await passaUnMese();
    expect(await db.select().from(articoli)).toHaveLength(0);
    expect(await db.select().from(movimenti)).toHaveLength(0);
  });

  it("un servizio del listino non è un articolo di inventario", async () => {
    await db.insert(articoli).values({ codice: "SRV", nome: "Montaggio", tipo: "Servizio", costo: 0, prezzo: 50, qty: 0, soglia: 0 });
    come("ceo");
    expect(await elimina("Articolo", "SRV")).toMatchObject({ ok: false });
    expect(await archivia("Articolo", "SRV")).toMatchObject({ ok: false });
  });
});

describe("le eliminazioni del CEO aspettano un mese", () => {
  beforeEach(() => come("ceo"));

  it("la scheda va subito in archivio ma esiste ancora; dopo un mese sparisce e resta scritto", async () => {
    const tra30 = Date.now() + 30 * 86_400_000;
    expect((await elimina("Trattativa", trattativa.id, "Errore")).messaggio).toMatch(/^Trattativa «Workstation»: eliminazione programmata per il \d\d\/\d\d\/\d{4}\. Fino ad allora si può annullare\.$/);
    expect(await laTrattativa()).toMatchObject({ archiviatoIl: expect.any(Date), motivoArchivio: "In eliminazione: Errore" });
    const [r] = await richieste();
    expect(r).toMatchObject({ stato: "Programmata", richiedenteId: persone.ceo.id, eraArchiviata: false });
    expect(Math.abs(r.eseguiIl!.getTime() - tra30)).toBeLessThan(60_000);

    await concludiEliminazioni(); // non è ancora il momento
    expect(await laTrattativa()).toBeDefined();
    await passaUnMese();
    expect(await laTrattativa()).toBeUndefined();
    expect((await richieste())[0].stato).toBe("Approvata");
    expect(await ultimoLog()).toBe("Eliminazione programmata conclusa: Trattativa «Workstation»");
    expect((await db.select().from(storico)).map((s) => s.testo)).toEqual(["Trattativa «Workstation» eliminata dal CEO A. Neri. Motivo: Errore"]);
  });

  it("annullando, la scheda torna in elenco e non si elimina più", async () => {
    await elimina("Preventivo", preventivo.id, "Errore");
    expect(await annulla()).toMatchObject({ ok: true, messaggio: "Eliminazione annullata: Preventivo PV-1" });
    expect(await ilPreventivo()).toMatchObject({ archiviatoIl: null, motivoArchivio: "" });
    await passaUnMese();
    expect(await ilPreventivo()).toBeDefined();
    expect((await richieste())[0]).toMatchObject({ stato: "Annullata", commento: "Annullata da A. Neri" });
    expect(await annulla()).toMatchObject({ ok: false });
    expect(await elimina("Preventivo", preventivo.id)).toMatchObject({ ok: true }); // ci si può ripensare di nuovo
  });

  it("se era già archiviata, annullando torna in archivio con il suo motivo", async () => {
    await archivia("Trattativa", trattativa.id);
    await elimina("Trattativa", trattativa.id);
    expect((await laTrattativa()).motivoArchivio).toBe("Il cliente non risponde");
    await annulla();
    expect(await laTrattativa()).toMatchObject({ archiviatoIl: expect.any(Date), motivoArchivio: "Il cliente non risponde" });
  });

  it("solo il CEO annulla, e nessuno la ripristina o la rielimina aggirando l'annullamento", async () => {
    await elimina("Trattativa", trattativa.id);
    expect((await elimina("Trattativa", trattativa.id)).messaggio).toContain("eliminazione già programmata");
    come("comm");
    expect(await annulla()).toMatchObject({ ok: false });
    expect((await ripristina("Trattativa", trattativa.id)).messaggio).toContain("il CEO deve annullarla");
    expect(await elimina("Trattativa", trattativa.id)).toMatchObject({ ok: false });
    expect((await eliminazioniAperte("Trattativa")).get(String(trattativa.id))?.stato).toBe("Programmata");
  });

  it("se nel mese è stata usata non si elimina: resta in archivio e il CEO viene avvisato", async () => {
    expect(await elimina("Articolo", "MOUSE")).toMatchObject({ ok: true });
    await elimina("Evento", evento.id);
    await db.update(articoli).set({ qty: 4 });
    await passaUnMese();
    expect(await db.select().from(articoli)).toMatchObject([{ codice: "MOUSE", attivo: false }]);
    expect(await avvisiDi("ceo")).toEqual(["Articolo MOUSE Mouse: non eliminato, ha ancora 4 pz in magazzino. Resta in archivio."]);
    expect(await db.select().from(eventi)).toHaveLength(0); // le altre vanno avanti
    expect((await richieste()).map((r) => r.stato)).toEqual(["Annullata", "Approvata"]);
  });
});

describe("log attività", () => {
  let ids: string;
  beforeEach(async () => {
    const righe = await db
      .insert(logAttivita)
      .values([1, 2, 3].map((n) => ({ staffId: persone.comm.id, nome: "M. Bianchi", ruolo: "comm" as const, azione: `Attività ${n}` })))
      .returning();
    ids = righe.slice(0, 2).map((r) => r.id).join(",");
  });

  it("l'Amministrazione archivia più attività insieme con una sola nuova riga nel log", async () => {
    come("amm");
    expect(await archivia("Log", ids)).toMatchObject({ ok: true, messaggio: "2 attività del log archiviate. Motivo: Periodo già controllato" });
    const righe = await db.select().from(logAttivita).orderBy(logAttivita.id);
    expect(righe.filter((r) => r.archiviatoIl).map((r) => r.azione)).toEqual(["Attività 1", "Attività 2"]);
    expect(righe.at(-1)!.azione).toBe("2 attività del log archiviate. Motivo: Periodo già controllato");
    expect(righe).toHaveLength(4);
  });

  it("un commerciale non tocca il log; l'eliminazione chiesta dall'Amministrazione aspetta il CEO", async () => {
    expect(await elimina("Log", ids)).toMatchObject(NON_TUA);
    come("amm");
    expect(await elimina("Log", ids)).toMatchObject({ ok: true });
    expect((await elimina("Log", ids.split(",")[0])).messaggio).toContain("c'è già una richiesta di eliminazione");
    expect((await db.select().from(logAttivita)).map((r) => r.azione)).toContain("Attività 1");
    come("ceo");
    expect(await decidi("Approvata")).toMatchObject({ ok: true });
    await passaUnMese();
    const rimaste = (await db.select().from(logAttivita).orderBy(logAttivita.id)).map((r) => r.azione);
    expect(rimaste).toEqual(["Attività 3", "Richiesta di eliminazione inviata al CEO: 2 attività del log", expect.stringMatching(/^Eliminazione approvata: 2 attività del log\. Si elimina il/), "Eliminazione programmata conclusa: 2 attività del log"]);
  });

  it("al massimo 100 attività alla volta", async () => {
    come("amm");
    expect(await archivia("Log", Array.from({ length: 101 }, (_, i) => i + 1).join(","))).toMatchObject({ ok: false });
  });
});

describe("modificare una trattativa", () => {
  const modifica = async (campi: Record<string, string | number> = {}) =>
    modificaTrattativa(
      modulo({ id: trattativa.id, clienteId: cliente.id, titolo: "Due workstation", valore: "3100.50", prossimaAzione: "Richiamare", entro: "2027-01-15", fase: trattativa.fase, aggiornatoIl: (await laTrattativa()).aggiornatoIl.toISOString(), ...campi }),
    );

  it("il responsabile corregge i dati senza cambiare fase", async () => {
    expect(await modifica()).toMatchObject({ ok: true, messaggio: "Trattativa «Due workstation» aggiornata" });
    expect(await laTrattativa()).toMatchObject({ titolo: "Due workstation", valore: 3100.5, prossimaAzione: "Richiamare", entro: "2027-01-15", fase: trattativa.fase, responsabileId: persone.comm.id });
    expect(await modifica({ entro: "" })).toMatchObject({ ok: true });
    expect((await laTrattativa()).entro).toBeNull();
  });

  it("dalla stessa finestra si sposta di fase; una conclusa si corregge ma non si sposta più", async () => {
    expect(await modifica({ fase: "vinta" })).toMatchObject({ ok: true });
    expect((await laTrattativa()).fase).toBe("vinta");
    expect(await modifica({ fase: "contatto" })).toMatchObject({ ok: false });
    expect(await modifica({ fase: "inesistente" })).toMatchObject({ ok: false });
    expect(await modifica({ fase: "vinta", titolo: "Consegnata" })).toMatchObject({ ok: true });
    expect(await laTrattativa()).toMatchObject({ fase: "vinta", titolo: "Consegnata" });
  });

  it("un altro commerciale no, il CEO sì; i campi non validi sono rifiutati", async () => {
    come("comm2");
    expect(await modifica()).toMatchObject({ ok: false });
    come("ceo");
    expect(await modifica({ titolo: " " })).toMatchObject({ ok: false });
    expect(await modifica({ valore: -1 })).toMatchObject({ ok: false });
    expect((await laTrattativa()).titolo).toBe("Workstation");
    expect(await modifica()).toMatchObject({ ok: true });
  });

  it("chi salva su una versione vecchia viene fermato", async () => {
    const vecchia = (await laTrattativa()).aggiornatoIl.toISOString();
    await modifica();
    expect(await modifica({ titolo: "Sovrascritta", aggiornatoIl: vecchia })).toMatchObject({ ok: false });
    expect((await laTrattativa()).titolo).toBe("Due workstation");
  });

  it("il cliente disattivato resta se c'era già, ma non si può scegliere", async () => {
    const [spento] = await db.insert(clienti).values({ codice: "CL-2", tipo: "Azienda", nome: "Spento Srl", email: "s@prova.example", responsabileId: persone.comm.id, disattivatoIl: new Date() }).returning();
    expect(await modifica({ clienteId: spento.id })).toMatchObject({ ok: false });
    await db.update(clienti).set({ disattivatoIl: new Date() }).where(eq(clienti.id, cliente.id));
    expect(await modifica()).toMatchObject({ ok: true });
  });
});
