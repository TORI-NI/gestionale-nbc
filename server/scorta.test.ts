import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, notifiche, ordineRighe, ordini } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// Le azioni girano davvero (ruoli, campi, transazioni); cambiano solo connessione e persona collegata.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { assegnaOrdine, rettificaGiacenza } = await import("./operativo");

let db: DbProva;
let persone: Record<"ceo" | "comm" | "mag" | "tec" | "amm", Persona>;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const avvisiDi = async (chi: keyof typeof persone) => db.select().from(notifiche).where(eq(notifiche.staffId, persone[chi].id));
const giacenza = async (codice: string) => (await db.select().from(articoli).where(eq(articoli.codice, codice)))[0].qty;

async function creaOrdine(righe: { codice: string; qty: number }[]) {
  const [c] = await db.insert(clienti).values({ codice: "CL-1", tipo: "Azienda", nome: "Cliente Prova", email: "c@prova.example", responsabileId: persone.comm.id }).returning();
  const [o] = await db.insert(ordini).values({ codice: "ORD-001", clienteId: c.id, titolo: "Workstation" }).returning();
  await db.insert(ordineRighe).values(righe.map((r) => ({ ordineId: o.id, articoloCodice: r.codice, descrizione: r.codice, qty: r.qty })));
  return o.id;
}

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    mag: await aggiungiPersona(db, "G. Russo", "mag"),
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
    amm: await aggiungiPersona(db, "A. Conti", "amm"),
  };
  await db.insert(articoli).values([
    { codice: "GPU-4070S", nome: "NVIDIA RTX 4070 Super", tipo: "Componente", costo: 520, prezzo: 659, qty: 3, soglia: 2 },
    { codice: "RAM-32", nome: "Kit RAM DDR5 32 GB", tipo: "Componente", costo: 95, prezzo: 135, qty: 8, soglia: 4 },
  ]);
  come("mag");
});

describe("articolo sotto scorta (#17)", () => {
  it("quando la giacenza scende alla soglia avvisa Commerciale e CEO con articolo e quantità", async () => {
    expect(await rettificaGiacenza(modulo({ codice: "GPU-4070S", delta: -1 }))).toMatchObject({ ok: true });
    const [comm] = await avvisiDi("comm");
    expect(comm.testo).toBe("Sotto scorta: NVIDIA RTX 4070 Super, rimasti 2 pz (soglia 2)");
    expect(comm.href).toBe("/preventivi");
    const [ceo] = await avvisiDi("ceo");
    expect(ceo.testo).toBe(comm.testo);
    expect(ceo.href).toBe("/inventario/GPU-4070S");
    expect(await avvisiDi("tec")).toHaveLength(0);
    expect(await avvisiDi("amm")).toHaveLength(0);
  });

  it("avvisa una volta sola quando l'articolo entra sotto scorta, non a ogni pezzo in meno", async () => {
    await rettificaGiacenza(modulo({ codice: "GPU-4070S", delta: -1 }));
    await rettificaGiacenza(modulo({ codice: "GPU-4070S", delta: -1 }));
    expect(await avvisiDi("comm")).toHaveLength(1);
  });

  it("non avvisa finché resta sopra la soglia né quando la giacenza sale", async () => {
    await rettificaGiacenza(modulo({ codice: "RAM-32", delta: -1 }));
    await rettificaGiacenza(modulo({ codice: "GPU-4070S", delta: 1 }));
    expect(await avvisiDi("comm")).toHaveLength(0);
  });

  it("avvisa anche quando i pezzi escono per un ordine", async () => {
    const id = await creaOrdine([{ codice: "RAM-32", qty: 5 }]);
    expect(await assegnaOrdine(modulo({ id, tecnicoId: persone.tec.id }))).toMatchObject({ ok: true });
    expect((await avvisiDi("comm")).map((n) => n.testo)).toEqual(["Sotto scorta: Kit RAM DDR5 32 GB, rimasti 3 pz (soglia 4)"]);
  });
});

describe("ordine bloccato per pezzi mancanti (#17)", () => {
  it("avvisa Commerciale e CEO con l'ordine e i pezzi mancanti, anche se l'operazione viene annullata", async () => {
    const id = await creaOrdine([
      { codice: "GPU-4070S", qty: 5 },
      { codice: "RAM-32", qty: 2 },
    ]);
    const esito = await assegnaOrdine(modulo({ id, tecnicoId: persone.tec.id }));
    expect(esito).toMatchObject({ ok: false });
    expect(esito.messaggio).toContain("Giacenza insufficiente: NVIDIA RTX 4070 Super (servono 5, disponibili 3)");
    for (const chi of ["comm", "ceo"] as const) {
      const [n] = await avvisiDi(chi);
      expect(n, chi).toMatchObject({ testo: "ORD-001 bloccato, mancano pezzi: NVIDIA RTX 4070 Super (servono 5, disponibili 3)", href: "/ordini/ORD-001" });
    }
    // l'operazione resta annullata: nessun pezzo scaricato, ordine non assegnato
    expect(await giacenza("RAM-32")).toBe(8);
    expect((await db.select().from(ordini))[0]).toMatchObject({ stato: "Da preparare", tecnicoId: null });
  });

  it("riprovando non ripete l'avviso finché il precedente non è stato letto", async () => {
    const id = await creaOrdine([{ codice: "GPU-4070S", qty: 5 }]);
    await assegnaOrdine(modulo({ id, tecnicoId: persone.tec.id }));
    await assegnaOrdine(modulo({ id, tecnicoId: persone.tec.id }));
    expect(await avvisiDi("comm")).toHaveLength(1);
    await db.update(notifiche).set({ lettaIl: new Date() });
    await assegnaOrdine(modulo({ id, tecnicoId: persone.tec.id }));
    expect(await avvisiDi("comm")).toHaveLength(2);
  });
});
