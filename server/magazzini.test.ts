import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, movimenti, ordineRighe, ordini } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// Le azioni girano davvero (ruoli, campi, transazioni); cambiano solo connessione e persona collegata.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { trasferisciPezzi } = await import("./trasferimenti");
const { assegnaOrdine } = await import("./operativo");
const { giacenzeMagazzini } = await import("./magazzino");

let db: DbProva;
let mag: Persona;
let tec: Persona;
let ordineId: number;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const trasferisci = (campi: Record<string, string | number> = {}) => trasferisciPezzi(modulo({ codice: "RAM-32-D5", qty: 2, da: "CENTRALE", a: "NEG-FI", ...campi }));
const giacenza = async () => (await giacenzeMagazzini(db as never, ["RAM-32-D5"])).get("RAM-32-D5")!;
const totale = async () => (await db.select().from(articoli).where(eq(articoli.codice, "RAM-32-D5")))[0].qty;

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  mag = await aggiungiPersona(db, "G. Russo", "mag");
  tec = await aggiungiPersona(db, "L. Marini", "tec");
  ambiente.io = mag;
  await db.insert(articoli).values({ codice: "RAM-32-D5", nome: "RAM 32 GB DDR5", tipo: "Componente", costo: 90, prezzo: 129, qty: 5, soglia: 1 });
  const [c] = await db.insert(clienti).values({ codice: "CL-001", tipo: "Azienda", nome: "Studio Demo Rossi", email: "demo@prova.example", responsabileId: mag.id }).returning();
  const [o] = await db.insert(ordini).values({ codice: "OC-410", clienteId: c.id, titolo: "Workstation" }).returning();
  ordineId = o.id;
  await db.insert(ordineRighe).values({ ordineId, articoloCodice: "RAM-32-D5", descrizione: "RAM 32 GB DDR5", qty: 2 });
});

describe("magazzini collegati al Centrale (#76)", () => {
  it("all'inizio tutto è nel Centrale", async () => {
    expect(Object.fromEntries(await giacenza())).toEqual({ CENTRALE: 5, "NEG-FI": 0, "NEG-PO": 0 });
  });

  it("un trasferimento sposta i pezzi e lascia uguale il totale", async () => {
    expect(await trasferisci()).toMatchObject({ ok: true, messaggio: "2 pz di RAM-32-D5 trasferiti da Magazzino centrale a Negozio Firenze" });
    expect(Object.fromEntries(await giacenza())).toEqual({ CENTRALE: 3, "NEG-FI": 2, "NEG-PO": 0 });
    expect(await totale()).toBe(5);
    const causali = (await db.select().from(movimenti)).map((m) => m.causale);
    expect(causali).toEqual(["Trasferimento a NEG-FI", "[NEG-FI] Trasferimento da CENTRALE"]);
  });

  it("rifiuta se nel magazzino di partenza non bastano i pezzi, o se partenza e arrivo coincidono", async () => {
    expect(await trasferisci({ da: "NEG-FI", a: "CENTRALE" })).toMatchObject({ ok: false, messaggio: "Negozio Firenze ha solo 0 pz di RAM-32-D5." });
    expect(await trasferisci({ a: "CENTRALE" })).toMatchObject({ ok: false, messaggio: "Scegli due magazzini diversi." });
    expect(await db.select().from(movimenti)).toHaveLength(0);
  });

  it("solo Magazziniere e CEO trasferiscono", async () => {
    ambiente.io = tec;
    expect(await trasferisci()).toMatchObject({ ok: false, messaggio: "Il tuo ruolo non può eseguire questa operazione." });
  });

  it("l'ordine trasferito a un negozio preleva i pezzi da quel negozio", async () => {
    await trasferisci({ ordine: "oc-410" });
    expect(await assegnaOrdine(modulo({ id: ordineId, tecnicoId: tec.id }))).toMatchObject({ ok: true });
    expect(Object.fromEntries(await giacenza())).toEqual({ CENTRALE: 3, "NEG-FI": 0, "NEG-PO": 0 });
    expect(await totale()).toBe(3);
    // dopo il prelievo non si trasferisce più per quell'ordine
    expect(await trasferisci({ ordine: "OC-410" })).toMatchObject({ ok: false, messaggio: "I pezzi di OC-410 sono già stati prelevati." });
  });

  it("se il negozio dell'ordine non ha i pezzi, il prelievo si ferma anche se il Centrale li ha", async () => {
    await trasferisci({ qty: 1, ordine: "OC-410" });
    expect(await assegnaOrdine(modulo({ id: ordineId, tecnicoId: tec.id }))).toMatchObject({
      ok: false,
      messaggio: "Giacenza insufficiente in Negozio Firenze: RAM 32 GB DDR5 (servono 2, disponibili 1)",
    });
    expect(await totale()).toBe(5);
  });
});
