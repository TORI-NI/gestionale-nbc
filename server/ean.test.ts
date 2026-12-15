import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli } from "@/db/schema";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { creaArticolo, modificaArticolo } = await import("./operativo");
const { articoloDaScansione } = await import("./articolo");

let db: DbProva;
const EAN = "4006381333931";

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const nuovo = (codice: string, ean: string) => creaArticolo(modulo({ codice, nome: `Articolo ${codice}`, tipo: "Periferica", costo: 10, prezzo: 20, qty: 1, soglia: 0, ean }));
// #62: come dalla scheda appena aperta, con la versione dell'articolo letta adesso
const modifica = async (codice: string, ean: string) => {
  const [a] = await db.select().from(articoli).where(eq(articoli.codice, codice));
  return modificaArticolo(modulo({ codice, nome: `Articolo ${codice}`, tipo: "Periferica", costo: 10, prezzo: 20, soglia: 0, ean, aggiornatoIl: a.aggiornatoIl.toISOString() }));
};
const eanDi = async (codice: string) => (await db.select().from(articoli).where(eq(articoli.codice, codice)))[0].ean;

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  ambiente.io = await aggiungiPersona(db, "G. Russo", "mag");
});

describe("EAN sull'articolo (#24)", () => {
  it("si salva alla creazione, ripulito da spazi; vuoto vuol dire nessun EAN", async () => {
    expect(await nuovo("MOUSE", " 4006381 333931 ")).toMatchObject({ ok: true });
    expect(await eanDi("MOUSE")).toBe(EAN);
    expect(await nuovo("TAPPETINO", "")).toMatchObject({ ok: true });
    expect(await eanDi("TAPPETINO")).toBeNull();
  });

  it("due articoli non possono avere lo stesso EAN", async () => {
    await nuovo("MOUSE", EAN);
    expect(await nuovo("ALTRO", EAN)).toEqual({ ok: false, messaggio: `Il codice a barre ${EAN} è già usato da Articolo MOUSE (MOUSE).` });
    await nuovo("ALTRO", "");
    expect(await modifica("ALTRO", EAN)).toMatchObject({ ok: false });
    expect(await eanDi("ALTRO")).toBeNull();
  });

  it("rifiuta un EAN non valido", async () => {
    expect(await nuovo("MOUSE", "4006381333932")).toMatchObject({ ok: false });
    expect(await db.select().from(articoli)).toHaveLength(0);
  });

  it("con Modifica si aggiunge, si cambia o si toglie l'EAN; risalvarlo uguale va bene", async () => {
    await nuovo("MOUSE", "");
    expect(await modifica("MOUSE", EAN)).toMatchObject({ ok: true });
    expect(await modifica("MOUSE", EAN)).toMatchObject({ ok: true });
    expect(await eanDi("MOUSE")).toBe(EAN);
    expect(await modifica("MOUSE", "")).toMatchObject({ ok: true });
    expect(await eanDi("MOUSE")).toBeNull();
  });
});

describe("scansione (#24)", () => {
  it("trova l'articolo dall'EAN, anche con spazi, e anche dal codice interno", async () => {
    await nuovo("MOUSE", EAN);
    expect((await articoloDaScansione(` ${EAN} `))?.codice).toBe("MOUSE");
    expect((await articoloDaScansione("mouse"))?.codice).toBe("MOUSE");
  });

  it("un codice sconosciuto non trova nulla", async () => {
    expect(await articoloDaScansione("8001234567897")).toBeNull();
    expect(await articoloDaScansione("")).toBeNull();
  });
});
