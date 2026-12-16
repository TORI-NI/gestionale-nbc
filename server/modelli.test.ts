import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, modelliPreventivo, modelloRighe, preventivi, preventivoRighe, storico } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/formato", async (originale) => ({ ...(await originale<typeof import("@/lib/formato")>()), oggi: () => "2026-12-14" }));

const { creaPreventivo, eliminaModello, salvaModello } = await import("./commerciale");

let db: DbProva;
let comm: Persona;
let comm2: Persona;
let ceo: Persona;
let tec: Persona;
let clienteId: number;
let origine: typeof preventivi.$inferSelect;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (p: Persona) => {
  ambiente.io = p;
};
const preventivoDa = async (codice: string) => (await db.select().from(preventivi).where(eq(preventivi.codice, codice)))[0];
const righeDi = (id: number) => db.select().from(preventivoRighe).where(eq(preventivoRighe.preventivoId, id)).orderBy(asc(preventivoRighe.id));
const ilModello = async () => (await db.select().from(modelliPreventivo))[0];
const salvaGaming = () => salvaModello(modulo({ id: origine.id, nome: "PC gaming base", descrizione: "Per clienti privati" }));
const codiceDa = (vai: unknown) => String(vai).split("/").pop()!;

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  comm = (await aggiungiPersona(db, "M. Bianchi", "comm")) as unknown as Persona;
  comm2 = (await aggiungiPersona(db, "P. Verdi", "comm")) as unknown as Persona;
  ceo = (await aggiungiPersona(db, "N. Bartoli", "ceo")) as unknown as Persona;
  tec = (await aggiungiPersona(db, "L. Marini", "tec")) as unknown as Persona;
  come(comm);
  const [c] = await db.insert(clienti).values({ codice: "CL-00001", tipo: "Azienda", nome: "Alfa Demo Srl", email: "alfa@prova.example", responsabileId: comm.id }).returning();
  clienteId = c.id;
  await db.insert(articoli).values([
    { codice: "GPU-4070S", nome: "NVIDIA RTX 4070 Super", tipo: "Componente", costo: 520, prezzo: 659, qty: 3, soglia: 2 },
    { codice: "RAM-32", nome: "Kit RAM DDR5 32 GB", tipo: "Componente", costo: 95, prezzo: 135, qty: 8, soglia: 4 },
  ]);
  [origine] = await db
    .insert(preventivi)
    .values({ codice: "PV-2025-050", clienteId, responsabileId: comm.id, titolo: "Workstation grafica" })
    .returning();
  await db.insert(preventivoRighe).values([
    { preventivoId: origine.id, articoloCodice: "GPU-4070S", descrizione: "NVIDIA RTX 4070 Super", prezzo: 600, costo: 500, qty: 2, sconto: 5 },
    { preventivoId: origine.id, articoloCodice: "RAM-32", descrizione: "Kit RAM DDR5 32 GB", prezzo: 135, costo: 95, qty: 4, sconto: 0 },
  ]);
}, 60_000);

describe("salvare un preventivo come modello (#70)", () => {
  it("salva articoli, quantità e sconti e lo scrive nello storico del preventivo", async () => {
    expect(await salvaGaming()).toMatchObject({ ok: true, messaggio: "Modello «PC gaming base» salvato con 2 voci" });

    const m = await ilModello();
    expect(m).toMatchObject({ nome: "PC gaming base", descrizione: "Per clienti privati", creatoDa: comm.id });
    const voci = await db.select().from(modelloRighe).where(eq(modelloRighe.modelloId, m.id)).orderBy(asc(modelloRighe.id));
    expect(voci.map((v) => [v.articoloCodice, v.qty, v.sconto])).toEqual([
      ["GPU-4070S", 2, 5],
      ["RAM-32", 4, 0],
    ]);
    const [nota] = await db.select().from(storico).where(eq(storico.preventivoId, origine.id));
    expect(nota.testo).toBe("Salvato come modello «PC gaming base» (2 voci)");
  });

  it("non accetta due modelli con lo stesso nome, anche con maiuscole diverse", async () => {
    await salvaGaming();
    const r = await salvaModello(modulo({ id: origine.id, nome: "pc GAMING base", descrizione: "" }));
    expect(r).toMatchObject({ ok: false, messaggio: "Esiste già un modello chiamato «pc GAMING base»: scegli un altro nome." });
    expect(await db.select().from(modelliPreventivo)).toHaveLength(1);
  });

  it("non salva un preventivo senza voci né un nome vuoto", async () => {
    await db.delete(preventivoRighe);
    expect(await salvaGaming()).toMatchObject({ ok: false, messaggio: "Il preventivo non ha voci: non c'è niente da salvare come modello." });
    expect(await salvaModello(modulo({ id: origine.id, nome: "  ", descrizione: "" }))).toMatchObject({ ok: false });
    expect(await db.select().from(modelliPreventivo)).toEqual([]);
  });

  it("solo chi vende (commerciale e CEO) può salvare modelli", async () => {
    come(tec);
    expect(await salvaGaming()).toMatchObject({ ok: false });
    expect(await db.select().from(modelliPreventivo)).toEqual([]);
  });
});

describe("nuovo preventivo da un modello salvato (#70)", () => {
  it("copia le voci con quantità e sconti, con prezzi e descrizioni del listino attuale", async () => {
    await salvaGaming();
    const m = await ilModello();
    const r = await creaPreventivo(modulo({ clienteId, modello: `m-${m.id}`, titolo: "Gaming per Alfa" }));
    expect(r).toMatchObject({ ok: true });

    const nuovo = await preventivoDa(codiceDa((r as { vai?: string }).vai));
    expect(nuovo).toMatchObject({ stato: "Bozza", titolo: "Gaming per Alfa", clienteId, scadenza: "2026-12-29" });
    const righe = await righeDi(nuovo.id);
    expect(righe.map((v) => [v.articoloCodice, v.qty, v.sconto, Number(v.prezzo), Number(v.costo)])).toEqual([
      ["GPU-4070S", 2, 5, 659, 520],
      ["RAM-32", 4, 0, 135, 95],
    ]);
    const [nota] = await db.select().from(storico).where(eq(storico.preventivoId, nuovo.id));
    expect(nota.testo).toBe("Preventivo creato dal modello «PC gaming base»");
  });

  it("salta gli articoli disattivati e lo dice", async () => {
    await salvaGaming();
    await db.update(articoli).set({ attivo: false }).where(eq(articoli.codice, "RAM-32"));
    const r = await creaPreventivo(modulo({ clienteId, modello: `m-${(await ilModello()).id}`, titolo: "Gaming" }));
    expect(r).toMatchObject({ ok: true });
    expect((r as { messaggio: string }).messaggio).toContain("1 articolo disattivato non copiato");

    const nuovo = await preventivoDa(codiceDa((r as { vai?: string }).vai));
    expect((await righeDi(nuovo.id)).map((v) => v.articoloCodice)).toEqual(["GPU-4070S"]);
  });

  it("un modello inesistente non crea nessun preventivo", async () => {
    const prima = (await db.select().from(preventivi)).length;
    const r = await creaPreventivo(modulo({ clienteId, modello: "m-9999", titolo: "Prova" }));
    expect(r).toMatchObject({ ok: false, messaggio: "Modello non trovato: forse è stato eliminato. Ricarica la pagina." });
    expect(await db.select().from(preventivi)).toHaveLength(prima);
  });

  it("i modelli fissi funzionano ancora e un valore strano viene rifiutato", async () => {
    expect(await creaPreventivo(modulo({ clienteId, modello: "vuoto", titolo: "Vuoto" }))).toMatchObject({ ok: true });
    expect(await creaPreventivo(modulo({ clienteId, modello: "m-abc", titolo: "Prova" }))).toMatchObject({ ok: false, messaggio: "Modello non valido" });
  });
});

describe("eliminare un modello (#70)", () => {
  it("un altro commerciale non può eliminarlo; chi l'ha creato sì", async () => {
    await salvaGaming();
    const m = await ilModello();

    come(comm2);
    expect(await eliminaModello(modulo({ id: m.id }))).toMatchObject({ ok: false, messaggio: "Solo chi ha creato il modello o il CEO può eliminarlo." });
    expect(await db.select().from(modelliPreventivo)).toHaveLength(1);

    come(comm);
    expect(await eliminaModello(modulo({ id: m.id }))).toMatchObject({ ok: true, messaggio: "Modello «PC gaming base» eliminato" });
    expect(await db.select().from(modelliPreventivo)).toEqual([]);
    expect(await db.select().from(modelloRighe)).toEqual([]);
  });

  it("il CEO può eliminarlo e i preventivi già creati dal modello restano", async () => {
    await salvaGaming();
    const m = await ilModello();
    const r = await creaPreventivo(modulo({ clienteId, modello: `m-${m.id}`, titolo: "Gaming" }));
    const nuovo = await preventivoDa(codiceDa((r as { vai?: string }).vai));

    come(ceo);
    expect(await eliminaModello(modulo({ id: m.id }))).toMatchObject({ ok: true });
    expect(await righeDi(nuovo.id)).toHaveLength(2);
  });
});
