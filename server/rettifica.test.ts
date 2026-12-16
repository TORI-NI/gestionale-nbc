import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, movimenti } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { rettificaGiacenza } = await import("./operativo");

let db: DbProva;
let mag: Persona;

const rettifica = (delta: string | number, motivo?: string) => {
  const fd = new FormData();
  if (motivo !== undefined) fd.set("motivo", motivo);
  fd.set("codice", "RAM-32");
  fd.set("delta", String(delta));
  return rettificaGiacenza(fd);
};
const giacenza = async () => (await db.select().from(articoli).where(eq(articoli.codice, "RAM-32")))[0].qty;
const registrati = async () => db.select().from(movimenti).where(eq(movimenti.articoloCodice, "RAM-32"));

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  mag = await aggiungiPersona(db, "G. Russo", "mag");
  ambiente.io = mag;
  await db.insert(articoli).values({ codice: "RAM-32", nome: "Kit RAM DDR5 32 GB", tipo: "Componente", costo: 95, prezzo: 135, qty: 8, soglia: 2 });
});

describe("rettifica della giacenza dalla finestra «Aggiorna giacenza» (#16)", () => {
  it("aggiunge 20 pezzi con un solo movimento", async () => {
    expect(await rettifica(20)).toMatchObject({ ok: true, messaggio: "Kit RAM DDR5 32 GB: 28 pz" });
    expect(await giacenza()).toBe(28);
    const elenco = await registrati();
    expect(elenco).toHaveLength(1);
    expect(elenco[0]).toMatchObject({ delta: 20, causale: "Rettifica manuale", staffId: mag.id });
  });

  it("toglie più pezzi insieme, fino a zero", async () => {
    expect(await rettifica(-8)).toMatchObject({ ok: true });
    expect(await giacenza()).toBe(0);
  });

  it("se si andrebbe sotto zero dà errore e non cambia nulla", async () => {
    expect(await rettifica(-9)).toEqual({ ok: false, messaggio: "La giacenza non può scendere sotto zero." });
    expect(await giacenza()).toBe(8);
    expect(await registrati()).toHaveLength(0);
  });

  it("rifiuta zero, decimali, testo e quantità oltre 9999", async () => {
    for (const sbagliato of [0, "2.5", "abc", 10000, -10000]) {
      expect(await rettifica(sbagliato)).toMatchObject({ ok: false });
    }
    expect(await giacenza()).toBe(8);
    expect(await registrati()).toHaveLength(0);
  });

  it("il motivo, se c'è, finisce nella causale del movimento", async () => {
    await rettifica(-1, "Pezzo rotto");
    await rettifica(1, "  ");
    expect(await giacenza()).toBe(8);
    expect((await registrati()).map((m) => m.causale).sort()).toEqual(["Rettifica manuale", "Rettifica manuale: Pezzo rotto"]);
  });

  it("un tecnico non può rettificare la giacenza", async () => {
    ambiente.io = await aggiungiPersona(db, "L. Marini", "tec");
    expect(await rettifica(5)).toMatchObject({ ok: false });
    expect(await giacenza()).toBe(8);
  });
});
