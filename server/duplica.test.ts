import { asc, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, preventivi, preventivoRighe, storico } from "@/db/schema";
import type { Tx } from "@/db";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => null }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/formato", async (originale) => ({ ...(await originale<typeof import("@/lib/formato")>()), oggi: () => "2026-12-14" }));

const { duplicaPreventivo } = await import("./duplica");

let db: DbProva;
let io: Persona;
let clienteA: number;
let clienteB: number;
let originale: typeof preventivi.$inferSelect;

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  io = (await aggiungiPersona(db, "M. Bianchi", "comm")) as unknown as Persona;
  const [a, b] = await db
    .insert(clienti)
    .values([
      { codice: "CL-1", tipo: "Azienda", nome: "Alfa Demo Srl", email: "alfa@prova.example", responsabileId: io.id },
      { codice: "CL-2", tipo: "Azienda", nome: "Beta Demo Srl", email: "beta@prova.example", responsabileId: io.id },
    ])
    .returning();
  clienteA = a.id;
  clienteB = b.id;
  await db.insert(articoli).values([
    { codice: "GPU-4070S", nome: "NVIDIA RTX 4070 Super", tipo: "Componente", costo: 520, prezzo: 659, qty: 3, soglia: 2 },
    { codice: "RAM-32", nome: "Kit RAM DDR5 32 GB", tipo: "Componente", costo: 95, prezzo: 135, qty: 8, soglia: 4 },
  ]);
  [originale] = await db
    .insert(preventivi)
    .values({ codice: "PV-2025-050", clienteId: clienteA, responsabileId: io.id, titolo: "Workstation grafica", stato: "Accettato", versione: 2, scadenza: "2026-01-10", priorita: "Alta", promemoriaGiorni: 5 })
    .returning();
  await db.insert(preventivoRighe).values([
    { preventivoId: originale.id, articoloCodice: "GPU-4070S", descrizione: "NVIDIA RTX 4070 Super", prezzo: 600, costo: 500, qty: 2, sconto: 5 },
    { preventivoId: originale.id, articoloCodice: "RAM-32", descrizione: "Kit RAM DDR5 32 GB", prezzo: 135, costo: 95, qty: 4, sconto: 0 },
  ]);
}, 60_000);

const righeDi = (id: number) => db.select().from(preventivoRighe).where(eq(preventivoRighe.preventivoId, id)).orderBy(asc(preventivoRighe.id));
const preventivoDa = async (codice: string) => (await db.select().from(preventivi).where(eq(preventivi.codice, codice)))[0];

describe("duplicazione preventivo (#38)", () => {
  it("crea una bozza nuova con codice proprio, stesse voci, quantità e sconti", async () => {
    const r = await db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, aggiornaPrezzi: false }));

    const nuovo = await preventivoDa(r.codice);
    expect(r.codice).not.toBe(originale.codice);
    expect(nuovo).toMatchObject({ stato: "Bozza", versione: 1, clienteId: clienteA, titolo: "Workstation grafica", responsabileId: io.id });
    const righe = await righeDi(nuovo.id);
    expect(righe.map((v) => [v.articoloCodice, v.qty, v.sconto, Number(v.prezzo)])).toEqual([
      ["GPU-4070S", 2, 5, 600],
      ["RAM-32", 4, 0, 135],
    ]);
  });

  it("non modifica il preventivo originale né le sue voci", async () => {
    const prima = await righeDi(originale.id);
    await db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, clienteId: clienteB, titolo: "Copia", aggiornaPrezzi: true }));

    expect(await preventivoDa("PV-2025-050")).toMatchObject({ stato: "Accettato", versione: 2, clienteId: clienteA, titolo: "Workstation grafica" });
    expect(await righeDi(originale.id)).toEqual(prima);
  });

  it("può intestare la copia a un altro cliente con un altro titolo", async () => {
    const r = await db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, clienteId: clienteB, titolo: "Workstation per Beta", aggiornaPrezzi: false }));
    expect(await preventivoDa(r.codice)).toMatchObject({ clienteId: clienteB, titolo: "Workstation per Beta" });
  });

  it("con aggiornaPrezzi prende prezzo e costo dal listino attuale", async () => {
    const r = await db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, aggiornaPrezzi: true }));

    expect(r.prezziCambiati).toBe(1);
    const gpu = (await righeDi((await preventivoDa(r.codice)).id))[0];
    expect([Number(gpu.prezzo), Number(gpu.costo)]).toEqual([659, 520]);
  });

  it("annota la duplicazione nello storico di entrambi i preventivi", async () => {
    const r = await db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, clienteId: clienteB, aggiornaPrezzi: false }));
    const nuovo = await preventivoDa(r.codice);

    const [suNuovo] = await db.select().from(storico).where(eq(storico.preventivoId, nuovo.id));
    const [suOriginale] = await db.select().from(storico).where(eq(storico.preventivoId, originale.id));
    expect(suNuovo.testo).toContain("duplicando PV-2025-050 per Beta Demo Srl");
    expect(suOriginale.testo).toBe(`Duplicato nel nuovo preventivo ${r.codice}`);
  });

  it("due duplicazioni danno due codici diversi", async () => {
    const uno = await db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, aggiornaPrezzi: false }));
    const due = await db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, aggiornaPrezzi: false }));
    expect(uno.codice).not.toBe(due.codice);
  });

  it("rifiuta un preventivo o un cliente inesistente", async () => {
    await expect(db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: 9999, aggiornaPrezzi: false }))).rejects.toThrow("Preventivo da duplicare non trovato.");
    await expect(db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, clienteId: 9999, aggiornaPrezzi: false }))).rejects.toThrow("Cliente non trovato.");
  });
  it("dà alla copia una scadenza nuova (#37) e tiene priorità e preavviso dell'originale", async () => {
    const r = await db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, aggiornaPrezzi: false }));
    expect(await preventivoDa(r.codice)).toMatchObject({ scadenza: "2026-12-29", priorita: "Alta", promemoriaGiorni: 5, avvisoScadenza: "" });
  });

  it("non copia le voci di articoli disattivati e lo scrive nello storico", async () => {
    await db.update(articoli).set({ attivo: false }).where(eq(articoli.codice, "RAM-32"));
    const r = await db.transaction((tx) => duplicaPreventivo(tx as unknown as Tx, io, { id: originale.id, aggiornaPrezzi: true }));
    const nuovo = await preventivoDa(r.codice);

    expect(r.vociSaltate).toBe(1);
    expect((await righeDi(nuovo.id)).map((v) => v.articoloCodice)).toEqual(["GPU-4070S"]);
    const [nota] = await db.select().from(storico).where(eq(storico.preventivoId, nuovo.id));
    expect(nota.testo).toContain("non copiate perché disattivate: RAM-32");
  });
});
