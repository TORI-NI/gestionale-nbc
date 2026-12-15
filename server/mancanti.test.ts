import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, notifiche, ordineRighe, ordini, storico } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// Le azioni girano davvero (ruoli, campi, transazioni); cambiano solo connessione e persona collegata.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { impostaArrivoPrevisto, inviaTaskPezzi, pezzoArrivato, segnalaMancante } = await import("./mancanti");
const { segnaPronto } = await import("./operativo");

let db: DbProva;
let persone: Record<"ceo" | "comm" | "mag" | "tec" | "tec2" | "amm", Persona>;
let ordineId: number;
let rigaGpu: number;
let rigaRam: number;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const rigaDb = async (id: number) => (await db.select().from(ordineRighe).where(eq(ordineRighe.id, id)))[0];
const avvisiDi = async (chi: keyof typeof persone) => db.select().from(notifiche).where(eq(notifiche.staffId, persone[chi].id));
const segnala = (rigaId: number, campi: Record<string, string | number> = {}) =>
  segnalaMancante(modulo({ id: ordineId, rigaId, motivo: "Difettoso all'apertura", qty: 1, avvisa: "entrambi", ...campi }));

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    mag: await aggiungiPersona(db, "G. Russo", "mag"),
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
    tec2: await aggiungiPersona(db, "S. Ferri", "tec"),
    amm: await aggiungiPersona(db, "A. Conti", "amm"),
  };
  await db.insert(articoli).values([
    { codice: "GPU-4070S", nome: "NVIDIA RTX 4070 Super 12 GB", tipo: "Componente", costo: 520, prezzo: 659, qty: 0, soglia: 2 },
    { codice: "RAM-32-D5", nome: "RAM 32 GB DDR5", tipo: "Componente", costo: 90, prezzo: 129, qty: 11, soglia: 4 },
  ]);
  const [c] = await db.insert(clienti).values({ codice: "CL-001", tipo: "Azienda", nome: "Studio Demo Rossi", email: "demo@prova.example", responsabileId: persone.comm.id }).returning();
  const [o] = await db
    .insert(ordini)
    .values({ codice: "OC-410", clienteId: c.id, titolo: "Workstation grafica", stato: "In assemblaggio", tecnicoId: persone.tec.id, prelevatoIl: new Date() })
    .returning();
  ordineId = o.id;
  const righe = await db
    .insert(ordineRighe)
    .values([
      { ordineId, articoloCodice: "GPU-4070S", descrizione: "NVIDIA RTX 4070 Super 12 GB", qty: 1 },
      { ordineId, articoloCodice: "RAM-32-D5", descrizione: "RAM 32 GB DDR5", qty: 2 },
    ])
    .returning();
  [rigaGpu, rigaRam] = righe.map((r) => r.id);
});

describe("segnala pezzo mancante (#26)", () => {
  it("il tecnico segnala, la riga va in attesa e Magazzino e CEO ricevono l'avviso", async () => {
    come("tec");
    expect(await segnala(rigaGpu, { nota: "ventola rotta" })).toMatchObject({ ok: true, messaggio: "NVIDIA RTX 4070 Super 12 GB: in attesa pezzo" });
    expect(await rigaDb(rigaGpu)).toMatchObject({ mancanteDaId: persone.tec.id, mancanteMotivo: "Difettoso all'apertura", mancanteQty: 1, mancanteNota: "ventola rotta", pronto: false });
    expect((await rigaDb(rigaGpu)).mancanteIl).toBeInstanceOf(Date);
    expect((await avvisiDi("mag"))[0]).toMatchObject({ href: "/ordini/OC-410" });
    expect((await avvisiDi("ceo"))[0].testo).toBe("L. Marini segnala mancante su OC-410: 1 × NVIDIA RTX 4070 Super 12 GB (difettoso all'apertura)");
    expect(await avvisiDi("amm")).toHaveLength(0);
    const [nota] = await db.select().from(storico).where(eq(storico.ordineId, ordineId));
    expect(nota.testo).toContain("Segnalato mancante: 1 × NVIDIA RTX 4070 Super 12 GB");
  });

  it("si può avvisare solo il magazzino", async () => {
    come("tec");
    await segnala(rigaGpu, { avvisa: "mag" });
    expect(await avvisiDi("mag")).toHaveLength(1);
    expect(await avvisiDi("ceo")).toHaveLength(0);
  });

  it("un altro tecnico, il commerciale e l'amministrazione non possono segnalare", async () => {
    come("tec2");
    expect(await segnala(rigaGpu)).toMatchObject({ ok: false, messaggio: "L'ordine OC-410 non è assegnato a te." });
    for (const chi of ["comm", "amm"] as const) {
      come(chi);
      expect(await segnala(rigaGpu), chi).toMatchObject({ ok: false, messaggio: "Il tuo ruolo non può eseguire questa operazione." });
    }
    expect((await rigaDb(rigaGpu)).mancanteIl).toBeNull();
  });

  it("controlla motivo, quantità e doppie segnalazioni", async () => {
    come("tec");
    expect(await segnala(rigaRam, { qty: 3 })).toMatchObject({ ok: false, messaggio: "Quantità mancante: al massimo 2, quanti ne servono all'ordine." });
    expect(await segnala(rigaRam, { motivo: "Boh" })).toMatchObject({ ok: false, messaggio: "Scegli il motivo" });
    await segnala(rigaRam);
    expect(await segnala(rigaRam)).toMatchObject({ ok: false, messaggio: "RAM 32 GB DDR5 è già segnalato come mancante." });
  });

  it("una riga in attesa non si segna pronta finché il pezzo non arriva", async () => {
    come("tec");
    await segnala(rigaGpu);
    expect(await segnaPronto(modulo({ id: ordineId, rigaId: rigaGpu, pronto: "true" }))).toMatchObject({ ok: false });
    expect((await rigaDb(rigaGpu)).pronto).toBe(false);
  });
});

describe("arrivo previsto e pezzo arrivato (#26)", () => {
  it("il magazzino indica la data e il tecnico viene avvisato", async () => {
    come("tec");
    await segnala(rigaGpu);
    come("mag");
    expect(await impostaArrivoPrevisto(modulo({ id: ordineId, rigaId: rigaGpu, arrivo: "2026-12-18" }))).toMatchObject({ ok: true, messaggio: "Arrivo previsto il 18/12/2026" });
    expect((await rigaDb(rigaGpu)).arrivoPrevisto).toBe("2026-12-18");
    expect((await avvisiDi("tec"))[0].testo).toBe("OC-410 · Arrivo previsto NVIDIA RTX 4070 Super 12 GB: 18/12/2026");
  });

  it("il tecnico non può cambiare la data di arrivo", async () => {
    come("tec");
    await segnala(rigaGpu);
    expect(await impostaArrivoPrevisto(modulo({ id: ordineId, rigaId: rigaGpu, arrivo: "2026-12-18" }))).toMatchObject({ ok: false });
  });

  it("«Pezzo arrivato» toglie l'attesa e la riga si può segnare pronta", async () => {
    come("tec");
    await segnala(rigaGpu);
    come("mag");
    await impostaArrivoPrevisto(modulo({ id: ordineId, rigaId: rigaGpu, arrivo: "2026-12-18" }));
    expect(await pezzoArrivato(modulo({ id: ordineId, rigaId: rigaGpu }))).toMatchObject({ ok: true });
    expect(await rigaDb(rigaGpu)).toMatchObject({ mancanteIl: null, mancanteDaId: null, mancanteQty: null, arrivoPrevisto: null });
    expect((await avvisiDi("tec")).at(-1)?.testo).toBe("OC-410: arrivato NVIDIA RTX 4070 Super 12 GB, puoi riprendere l'assemblaggio");
    come("tec");
    expect(await segnaPronto(modulo({ id: ordineId, rigaId: rigaGpu, pronto: "true" }))).toMatchObject({ ok: true });
  });
});

describe("task pezzi mancanti a Magazzino e Amministrazione", () => {
  it("invia un solo avviso con tutti i pezzi mancanti", async () => {
    come("tec");
    await segnala(rigaGpu);
    await segnala(rigaRam, { qty: 2, motivo: "Non trovato in magazzino" });
    expect(await inviaTaskPezzi(modulo({ id: ordineId }))).toMatchObject({ ok: true, messaggio: "Task inviato a Magazzino e Amministrazione (2 pezzi)" });
    const testo = "Task da L. Marini: per l'assemblaggio di OC-410 mancano 1 pz NVIDIA RTX 4070 Super 12 GB, 2 pz RAM 32 GB DDR5";
    expect((await avvisiDi("mag")).at(-1)?.testo).toBe(testo);
    expect((await avvisiDi("amm"))).toEqual([expect.objectContaining({ testo, href: "/ordini/OC-410" })]);
    expect(await avvisiDi("comm")).toHaveLength(0);
  });

  it("senza pezzi segnalati non parte nulla", async () => {
    come("tec");
    expect(await inviaTaskPezzi(modulo({ id: ordineId }))).toMatchObject({ ok: false, messaggio: "Nessun pezzo segnalato come mancante: usa prima «Segnala mancante» sulla riga." });
    expect(await avvisiDi("amm")).toHaveLength(0);
  });

  it("un tecnico non può inviarlo per un ordine non suo", async () => {
    come("tec");
    await segnala(rigaGpu);
    come("tec2");
    expect(await inviaTaskPezzi(modulo({ id: ordineId }))).toMatchObject({ ok: false, messaggio: "L'ordine OC-410 non è assegnato a te." });
  });
});
