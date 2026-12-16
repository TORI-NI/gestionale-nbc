import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienti, preventivi, storico, trattative } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// Collegare preventivi già esistenti dalla finestra della trattativa, e il controllo quando si cambia fase a mano.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { clienteRifiuta, creaPreventivo, creaTrattativa, modificaTrattativa, spostaTrattativa } = await import("./commerciale");

let db: DbProva;
let comm: Persona;
let ceo: Persona;
let alfa: number;
let beta: number;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const laTrattativa = async (id: number) => (await db.select().from(trattative).where(eq(trattative.id, id)))[0];
/** Codici dei preventivi collegati alla trattativa, dal più vecchio. */
const collegati = async (trattativaId: number) => (await db.select().from(preventivi).where(eq(preventivi.trattativaId, trattativaId)).orderBy(preventivi.id)).map((p) => p.codice);
const storicoDi = async (preventivoId: number) => (await db.select().from(storico).where(eq(storico.preventivoId, preventivoId)).orderBy(storico.id)).map((s) => s.testo);

let numero = 0;
const aggiungiPreventivo = async (campi: Partial<typeof preventivi.$inferInsert> = {}) =>
  (await db.insert(preventivi).values({ codice: `PV-T-${++numero}`, clienteId: alfa, responsabileId: comm.id, titolo: "Workstation", ...campi }).returning())[0];
const aggiungiTrattativa = async (campi: Partial<typeof trattative.$inferInsert> = {}) =>
  (await db.insert(trattative).values({ clienteId: alfa, titolo: "Due workstation", fase: "valutazione", responsabileId: comm.id, ...campi }).returning())[0];

const sposta = async (id: number, fase: string) => spostaTrattativa(modulo({ id, fase, aggiornatoIl: (await laTrattativa(id)).aggiornatoIl.toISOString() }));
const modifica = async (id: number, campi: Record<string, string | number> = {}) => {
  const t = await laTrattativa(id);
  return modificaTrattativa(modulo({ id, clienteId: t.clienteId, titolo: t.titolo, valore: t.valore, prossimaAzione: "", entro: "", fase: t.fase, aggiornatoIl: t.aggiornatoIl.toISOString(), ...campi }));
};

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  comm = (await aggiungiPersona(db, "M. Bianchi", "comm")) as unknown as Persona;
  ceo = (await aggiungiPersona(db, "N. Bartoli", "ceo")) as unknown as Persona;
  ambiente.io = comm;
  [alfa, beta] = (
    await db
      .insert(clienti)
      .values([
        { codice: "CL-1", tipo: "Azienda", nome: "Alfa Srl", email: "a@prova.example", responsabileId: comm.id },
        { codice: "CL-2", tipo: "Azienda", nome: "Beta Srl", email: "b@prova.example", responsabileId: comm.id },
      ])
      .returning()
  ).map((c) => c.id);
}, 60_000);

describe("collegare preventivi dalla finestra della trattativa", () => {
  it("se ne collegano più di uno e si tolgono; ogni preventivo lo ricorda nello storico", async () => {
    const t = await aggiungiTrattativa();
    const [a, b, c] = [await aggiungiPreventivo(), await aggiungiPreventivo(), await aggiungiPreventivo()];
    expect(await modifica(t.id, { preventivi: `${a.id},${b.id}` })).toMatchObject({ ok: true });
    expect(await collegati(t.id)).toEqual([a.codice, b.codice]);
    expect(await modifica(t.id, { preventivi: `${b.id},${c.id}` })).toMatchObject({ ok: true });
    expect(await collegati(t.id)).toEqual([b.codice, c.codice]);
    expect(await storicoDi(a.id)).toEqual(["Collegato alla trattativa «Due workstation»", "Scollegato dalla trattativa «Due workstation»"]);
    expect(await storicoDi(b.id)).toEqual(["Collegato alla trattativa «Due workstation»"]);
    expect(await modifica(t.id, { preventivi: "" })).toMatchObject({ ok: true });
    expect(await collegati(t.id)).toEqual([]);
  });

  it("salvare altro non tocca i collegamenti né riempie lo storico", async () => {
    const t = await aggiungiTrattativa();
    const p = await aggiungiPreventivo({ trattativaId: t.id });
    expect(await modifica(t.id, { valore: 10 })).toMatchObject({ ok: true });
    expect(await modifica(t.id, { valore: 20, preventivi: p.id })).toMatchObject({ ok: true });
    expect(await collegati(t.id)).toEqual([p.codice]);
    expect(await storicoDi(p.id)).toEqual([]);
  });

  it("rifiuta un preventivo di un altro cliente, inesistente o già di un'altra trattativa, senza collegare gli altri", async () => {
    const t = await aggiungiTrattativa();
    const libero = await aggiungiPreventivo();
    const altrui = await aggiungiPreventivo({ clienteId: beta });
    expect((await modifica(t.id, { preventivi: `${libero.id},${altrui.id}` })).messaggio).toContain(`${altrui.codice} è di un altro cliente`);
    expect((await modifica(t.id, { preventivi: 9999 })).messaggio).toContain("Preventivo da collegare non trovato");
    expect(await modifica(t.id, { preventivi: "1;drop" })).toMatchObject({ ok: false });
    const prima = await aggiungiTrattativa({ titolo: "La prima" });
    const preso = await aggiungiPreventivo({ trattativaId: prima.id });
    expect((await modifica(t.id, { preventivi: preso.id })).messaggio).toBe(`Il preventivo ${preso.codice} è già collegato alla trattativa «La prima».`);
    expect(await collegati(t.id)).toEqual([]);
    expect(await collegati(prima.id)).toEqual([preso.codice]);
  });

  it("cambiando cliente bisogna togliere anche i suoi preventivi", async () => {
    const t = await aggiungiTrattativa();
    const p = await aggiungiPreventivo({ trattativaId: t.id });
    expect(await modifica(t.id, { clienteId: beta, preventivi: p.id })).toMatchObject({ ok: false });
    expect(await modifica(t.id, { clienteId: beta })).toMatchObject({ ok: false });
    expect(await modifica(t.id, { clienteId: beta, preventivi: "" })).toMatchObject({ ok: true });
  });

  it("una trattativa nuova può nascere già collegata", async () => {
    const p = await aggiungiPreventivo({ stato: "Inviato" });
    const nuova = { titolo: "Nuova", valore: 100, prossimaAzione: "", entro: "" };
    expect(await creaTrattativa(modulo({ ...nuova, clienteId: beta, preventivi: p.id }))).toMatchObject({ ok: false });
    expect(await creaTrattativa(modulo({ ...nuova, clienteId: alfa, preventivi: p.id }))).toMatchObject({ ok: true });
    const [t] = await db.select().from(trattative);
    expect(await collegati(t.id)).toEqual([p.codice]);
    expect(await creaTrattativa(modulo({ ...nuova, clienteId: alfa, preventivi: "" }))).toMatchObject({ ok: true });
  });
});

describe("creare il preventivo dalla trattativa", () => {
  const crea = (trattativaId: number, clienteId = alfa) => creaPreventivo(modulo({ clienteId, modello: "vuoto", titolo: "Proposta", trattativaId }));

  it("è del responsabile della trattativa, anche se lo crea il CEO", async () => {
    const t = await aggiungiTrattativa();
    ambiente.io = ceo;
    expect(await crea(t.id)).toMatchObject({ ok: true });
    expect((await db.select().from(preventivi))[0]).toMatchObject({ trattativaId: t.id, responsabileId: comm.id });
  });

  it("una finestra aperta prima non può togliere il collegamento senza saperlo", async () => {
    const t = await aggiungiTrattativa();
    await crea(t.id);
    expect(await modifica(t.id, { preventivi: "", aggiornatoIl: t.aggiornatoIl.toISOString() })).toMatchObject({ ok: false });
    expect(await collegati(t.id)).toHaveLength(1);
  });
});

describe("controllo quando si sposta una trattativa", () => {
  it("trascinandola, la fase deve andare d'accordo con il preventivo collegato", async () => {
    const t = await aggiungiTrattativa();
    const p = await aggiungiPreventivo({ stato: "Approvato", trattativaId: t.id });
    expect(await sposta(t.id, "preventivo")).toMatchObject({ ok: false, messaggio: `${p.codice} è «Approvato»: prima va segnato come inviato al cliente.` });
    await db.update(preventivi).set({ stato: "Inviato" });
    expect(await sposta(t.id, "preventivo")).toMatchObject({ ok: true });
    expect(await sposta(t.id, "vinta")).toMatchObject({ ok: false, messaggio: `${p.codice} è «Inviato»: la trattativa è vinta quando il cliente accetta il preventivo.` });
    await db.update(preventivi).set({ stato: "Accettato" });
    expect(await sposta(t.id, "persa")).toMatchObject({ ok: false });
    expect(await sposta(t.id, "vinta")).toMatchObject({ ok: true });
    expect((await laTrattativa(t.id)).fase).toBe("vinta");
  });

  it("con più preventivi basta che uno sia arrivato a quel punto", async () => {
    const t = await aggiungiTrattativa();
    await aggiungiPreventivo({ stato: "Rifiutato", trattativaId: t.id });
    const secondo = await aggiungiPreventivo({ stato: "Bozza", trattativaId: t.id });
    expect((await sposta(t.id, "preventivo")).messaggio).toContain("Nessuno dei preventivi collegati è stato inviato");
    await db.update(preventivi).set({ stato: "Inviato" }).where(eq(preventivi.id, secondo.id));
    expect(await sposta(t.id, "preventivo")).toMatchObject({ ok: true });
  });

  it("senza preventivo si può chiudere, ma non dire che è inviato", async () => {
    const t = await aggiungiTrattativa();
    expect((await sposta(t.id, "preventivo")).messaggio).toContain("Nessun preventivo collegato");
    expect(await sposta(t.id, "vinta")).toMatchObject({ ok: true });
  });

  it("dalla finestra vale lo stesso controllo, con i preventivi scelti in quel momento", async () => {
    const [bozza, inviato] = [await aggiungiPreventivo(), await aggiungiPreventivo({ stato: "Inviato" })];
    const t = await aggiungiTrattativa();
    expect(await modifica(t.id, { fase: "preventivo" })).toMatchObject({ ok: false });
    expect(await modifica(t.id, { fase: "preventivo", preventivi: bozza.id })).toMatchObject({ ok: false });
    expect((await laTrattativa(t.id)).fase).toBe("valutazione");
    expect(await collegati(t.id)).toEqual([]);
    expect(await modifica(t.id, { fase: "preventivo", preventivi: `${bozza.id},${inviato.id}` })).toMatchObject({ ok: true });
    expect((await laTrattativa(t.id)).fase).toBe("preventivo");
    expect(await collegati(t.id)).toEqual([bozza.codice, inviato.codice]);
  });

  it("una trattativa già avanti si può ancora correggere senza cambiare fase", async () => {
    const t = await aggiungiTrattativa({ fase: "preventivo" });
    expect(await modifica(t.id, { valore: 900 })).toMatchObject({ ok: true });
  });

  it("collegando un preventivo già inviato o accettato la fase si allinea da sola", async () => {
    const t = await aggiungiTrattativa();
    const inviato = await aggiungiPreventivo({ stato: "Inviato" });
    expect(await modifica(t.id, { preventivi: inviato.id })).toMatchObject({ ok: true });
    expect((await laTrattativa(t.id)).fase).toBe("preventivo");
    const accettato = await aggiungiPreventivo({ stato: "Accettato" });
    expect(await modifica(t.id, { preventivi: `${inviato.id},${accettato.id}` })).toMatchObject({ ok: true });
    expect((await laTrattativa(t.id)).fase).toBe("vinta");
    expect(await storicoDi(accettato.id)).toContain("Trattativa «Due workstation» spostata in «Vinta»");

    const nuova = { titolo: "Nuova", valore: 100, prossimaAzione: "", entro: "", clienteId: alfa };
    const altro = await aggiungiPreventivo({ stato: "Accettato" });
    expect(await creaTrattativa(modulo({ ...nuova, preventivi: altro.id }))).toMatchObject({ ok: true });
    const [creata] = await db.select().from(trattative).where(eq(trattative.titolo, "Nuova"));
    expect(creata.fase).toBe("vinta");
  });
});

describe("il cliente rifiuta il preventivo (#105)", () => {
  const rifiuta = (id: number) => clienteRifiuta(modulo({ id, motivo: "Ha scelto un altro fornitore" }));

  it("il preventivo diventa «Non accettato» e la trattativa senza altri preventivi in corso è persa", async () => {
    const t = await aggiungiTrattativa({ fase: "preventivo" });
    const p = await aggiungiPreventivo({ trattativaId: t.id, stato: "Inviato" });
    expect(await rifiuta(p.id)).toMatchObject({ ok: true, messaggio: `Preventivo ${p.codice} segnato come non accettato` });
    expect((await db.select().from(preventivi).where(eq(preventivi.id, p.id)))[0]).toMatchObject({ stato: "Non accettato", decisoIl: expect.any(Date) });
    expect((await laTrattativa(t.id)).fase).toBe("persa");
    expect(await storicoDi(p.id)).toEqual(["Il cliente non ha accettato. Motivo: Ha scelto un altro fornitore", "Trattativa «Due workstation» spostata in «Persa»"]);
  });

  it("con un altro preventivo ancora in corso la trattativa resta aperta", async () => {
    const t = await aggiungiTrattativa({ fase: "preventivo" });
    const p = await aggiungiPreventivo({ trattativaId: t.id, stato: "Inviato" });
    await aggiungiPreventivo({ trattativaId: t.id, stato: "Bozza" });
    expect(await rifiuta(p.id)).toMatchObject({ ok: true });
    expect((await laTrattativa(t.id)).fase).toBe("preventivo");
  });

  it("si rifiuta solo un preventivo inviato", async () => {
    const p = await aggiungiPreventivo({ stato: "Bozza" });
    expect(await rifiuta(p.id)).toMatchObject({ ok: false });
  });
});
