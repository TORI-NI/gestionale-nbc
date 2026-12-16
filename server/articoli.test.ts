import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, movimenti, preventivi, preventivoRighe } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { creaArticolo, modificaArticolo } = await import("./operativo");
const { archiviaScheda, ripristinaScheda } = await import("./archivio");
const { aggiungiVoce } = await import("./commerciale");

let db: DbProva;
let persone: Record<"mag" | "comm" | "tec", Persona>;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const articolo = async (codice: string) => (await db.select().from(articoli).where(eq(articoli.codice, codice)))[0];
const archivia = () => archiviaScheda(modulo({ tipo: "Articolo", id: "215", motivo: "Fuori produzione" }));
const MACBOOK = { codice: "215", nome: "MacBook", tipo: "Computer", costo: 1500, prezzo: 1899, soglia: 1 };
/** Modifica dalla scheda appena aperta: con la versione dell'articolo letta adesso (#62). */
const modifica = async (campi: Record<string, string | number>) =>
  modificaArticolo(modulo({ ...campi, aggiornatoIl: (await articolo("215")).aggiornatoIl.toISOString() }));

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    mag: await aggiungiPersona(db, "G. Russo", "mag"),
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
  };
  ambiente.io = persone.mag;
  await db.insert(articoli).values({ codice: "215", nome: "MacBok", tipo: "Componente", costo: 1000, prezzo: 1200, qty: 3, soglia: 0 });
});

describe("categoria Computer (#11)", () => {
  it("si può creare un articolo di categoria Computer", async () => {
    expect(await creaArticolo(modulo({ codice: "PC-GAMING", nome: "PC Gaming", tipo: "Computer", costo: 900, prezzo: 1290, qty: 2, soglia: 1 }))).toMatchObject({ ok: true });
    expect(await articolo("PC-GAMING")).toMatchObject({ tipo: "Computer", qty: 2, attivo: true });
  });
});

describe("modificare un articolo (#22)", () => {
  it("corregge nome, categoria, costo, prezzo e soglia senza toccare codice e giacenza", async () => {
    expect(await modifica(MACBOOK)).toMatchObject({ ok: true, messaggio: "Articolo MacBook aggiornato" });
    expect(await articolo("215")).toMatchObject({ codice: "215", nome: "MacBook", tipo: "Computer", costo: 1500, prezzo: 1899, soglia: 1, qty: 3 });
    expect(await db.select().from(movimenti)).toHaveLength(0);
  });

  it("non trasforma un articolo di magazzino in un servizio", async () => {
    expect(await modifica({ ...MACBOOK, tipo: "Servizio" })).toMatchObject({ ok: false });
    expect((await articolo("215")).tipo).toBe("Componente");
  });

  it("rifiuta un codice inesistente e i campi non validi", async () => {
    expect(await modifica({ ...MACBOOK, codice: "NON-ESISTE" })).toEqual({ ok: false, messaggio: "Articolo non trovato." });
    expect(await modifica({ ...MACBOOK, nome: " " })).toMatchObject({ ok: false });
    expect(await modifica({ ...MACBOOK, prezzo: -1 })).toMatchObject({ ok: false });
    expect((await articolo("215")).nome).toBe("MacBok");
  });

  it("solo il magazzino e il CEO possono modificare", async () => {
    ambiente.io = persone.comm;
    expect(await modifica(MACBOOK)).toMatchObject({ ok: false });
    expect((await articolo("215")).nome).toBe("MacBok");
  });
});

describe("archiviare e ripristinare un articolo (#22)", () => {
  it("archivia e ripristina senza cancellare l'articolo né i suoi movimenti", async () => {
    await db.insert(movimenti).values({ articoloCodice: "215", delta: 3, causale: "Carico", staffId: persone.mag.id });
    expect(await archivia()).toMatchObject({ ok: true, messaggio: "Articolo 215 MacBok archiviato. Motivo: Fuori produzione" });
    expect(await articolo("215")).toMatchObject({ attivo: false, motivoArchivio: "Fuori produzione", archiviatoDaId: persone.mag.id });
    expect(await db.select().from(movimenti)).toHaveLength(1);
    expect(await ripristinaScheda(modulo({ tipo: "Articolo", id: "215" }))).toMatchObject({ ok: true, messaggio: "Articolo 215 MacBok ripristinato" });
    expect((await articolo("215")).attivo).toBe(true);
  });

  it("un tecnico non può archiviare", async () => {
    ambiente.io = persone.tec;
    expect(await archivia()).toMatchObject({ ok: false });
    expect((await articolo("215")).attivo).toBe(true);
  });

  it("un articolo archiviato non si può aggiungere a un preventivo", async () => {
    const [c] = await db.insert(clienti).values({ codice: "CL-1", tipo: "Azienda", nome: "Cliente", email: "c@prova.example", responsabileId: persone.comm.id }).returning();
    const [p] = await db.insert(preventivi).values({ codice: "PV-1", clienteId: c.id, responsabileId: persone.comm.id, titolo: "Prova" }).returning();
    await archivia();
    ambiente.io = persone.comm;
    expect(await aggiungiVoce(modulo({ id: p.id, codice: "215" }))).toEqual({ ok: false, messaggio: "Articolo archiviato: non si può aggiungere ai preventivi." });
    expect(await db.select().from(preventivoRighe)).toHaveLength(0);
  });
});
