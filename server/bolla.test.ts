import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, notifiche, ordineRighe, ordini, richiesteAcquisto } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// Le azioni girano davvero (ruoli, campi, transazioni); cambiano solo connessione e persona collegata.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { caricaBolla, chiAspetta } = await import("./bolla");

let db: DbProva;
let mag: Persona;
let tec: Persona;

const bolla = (righe: { codice: string; qty: number }[], numero = "F-9042") => {
  const fd = new FormData();
  fd.set("numero", numero);
  fd.set("righe", JSON.stringify(righe));
  return caricaBolla(fd);
};

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  mag = await aggiungiPersona(db, "G. Russo", "mag");
  tec = await aggiungiPersona(db, "L. Marini", "tec");
  ambiente.io = mag;
  await db.insert(articoli).values({ codice: "GPU-4070S", nome: "RTX 4070 Super", tipo: "Componente", costo: 500, prezzo: 650, qty: 0, soglia: 1 });
  const [c] = await db.insert(clienti).values({ codice: "CL-001", tipo: "Azienda", nome: "Studio Demo Rossi", email: "demo@prova.example", responsabileId: mag.id }).returning();
  // due ordini aspettano la stessa scheda video: il più vecchio è fermo per il pezzo mancante
  const [vecchio] = await db.insert(ordini).values({ codice: "OC-401", clienteId: c.id, titolo: "Workstation", tecnicoId: tec.id, creatoIl: new Date("2026-12-01") }).returning();
  const [nuovo] = await db.insert(ordini).values({ codice: "OC-402", clienteId: c.id, titolo: "PC gaming", creatoIl: new Date("2026-12-05") }).returning();
  await db.insert(ordineRighe).values([
    { ordineId: vecchio.id, articoloCodice: "GPU-4070S", descrizione: "RTX 4070 Super", qty: 1, mancanteIl: new Date(), mancanteDaId: tec.id },
    { ordineId: nuovo.id, articoloCodice: "GPU-4070S", descrizione: "RTX 4070 Super", qty: 1 },
  ]);
  await db.insert(richiesteAcquisto).values({ codice: "RA-001", articoloCodice: "GPU-4070S", qty: 3, stato: "Ordinata", richiedenteId: mag.id });
});

describe("bolla fornitore: a chi servono i pezzi (#74)", () => {
  it("prima del carico mostra gli ordini dal più vecchio e le richieste ordinate", async () => {
    expect(await chiAspetta(["GPU-4070S", "PSU-850G"])).toEqual({
      "GPU-4070S": ["OC-401 · 1 pz · in attesa pezzo", "OC-402 · 1 pz", "RA-001 · richiesta d'acquisto, 3 pz ordinati"],
    });
    ambiente.io = tec;
    expect(await chiAspetta(["GPU-4070S"])).toEqual({});
  });

  it("al carico chiude la richiesta, anche con arrivo parziale, e avvisa il tecnico dell'ordine fermo", async () => {
    expect(await bolla([{ codice: "GPU-4070S", qty: 2 }])).toMatchObject({ ok: true, messaggio: "Inventario aggiornato da scansione OCR (+2 pezzi, 1 richieste d'acquisto arrivate)" });
    expect((await db.select().from(richiesteAcquisto))[0]).toMatchObject({ stato: "Arrivata", qtyArrivata: 2 });
    expect((await db.select().from(articoli).where(eq(articoli.codice, "GPU-4070S")))[0].qty).toBe(2);
    expect((await db.select().from(notifiche).where(eq(notifiche.staffId, tec.id))).map((n) => [n.testo, n.href])).toEqual([
      ["Arrivato con la bolla F-9042: RTX 4070 Super per OC-401", "/ordini/OC-401"],
    ]);
    // la stessa bolla non si carica due volte
    expect(await bolla([{ codice: "GPU-4070S", qty: 2 }])).toMatchObject({ ok: false, messaggio: "La bolla F-9042 è già stata caricata." });
  });
});
