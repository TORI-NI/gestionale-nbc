import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienti, notifiche, preventivi } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown, oggi: "2026-12-14" }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/formato", async (originale) => ({ ...(await originale<typeof import("@/lib/formato")>()), oggi: () => ambiente.oggi }));

const { creaPreventivo, salvaScadenza } = await import("./commerciale");
const { controllaScadenze } = await import("./scadenze");

let db: DbProva;
let comm: Persona;
let tec: Persona;
const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const ilPreventivo = async () => (await db.select().from(preventivi))[0];
const avvisiDi = async (p: Persona) => (await db.select().from(notifiche).where(eq(notifiche.staffId, p.id))).map((n) => n.testo);

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  ambiente.oggi = "2026-12-14";
  comm = await aggiungiPersona(db, "M. Bianchi", "comm");
  tec = await aggiungiPersona(db, "L. Marini", "tec");
  ambiente.io = comm;
  const [c] = await db.insert(clienti).values({ codice: "CL-00001", tipo: "Azienda", nome: "Prova Srl", email: "p@esempio.it", responsabileId: comm.id }).returning();
  await creaPreventivo(modulo({ clienteId: c.id, modello: "vuoto", titolo: "Prova" }));
}, 60_000);

describe("scadenza del preventivo (#37)", () => {
  it("un preventivo nuovo ha una scadenza a 15 giorni, promemoria 3 giorni prima e priorità media", async () => {
    expect(await ilPreventivo()).toMatchObject({ scadenza: "2026-12-29", promemoriaGiorni: 3, priorita: "Media", notaScadenza: "" });
  });

  it("scadenza, promemoria, priorità e nota si modificano", async () => {
    const p = await ilPreventivo();
    const r = await salvaScadenza(modulo({ id: p.id, scadenza: "2026-12-20", promemoriaGiorni: 5, priorita: "Alta", notaScadenza: "Richiamare il titolare", aggiornatoIl: p.aggiornatoIl.toISOString() }));
    expect(r).toMatchObject({ ok: true, messaggio: `Scadenza di ${p.codice} aggiornata` });
    expect(await ilPreventivo()).toMatchObject({ scadenza: "2026-12-20", promemoriaGiorni: 5, priorita: "Alta", notaScadenza: "Richiamare il titolare" });
  });

  it("chi non lavora sui preventivi non può cambiare la scadenza", async () => {
    ambiente.io = tec;
    const p = await ilPreventivo();
    expect(await salvaScadenza(modulo({ id: p.id, scadenza: "2026-12-20", promemoriaGiorni: 3, priorita: "Alta", notaScadenza: "", aggiornatoIl: p.aggiornatoIl.toISOString() }))).toMatchObject({ ok: false });
    expect((await ilPreventivo()).priorita).toBe("Media");
  });
});

describe("alert automatici (#37)", () => {
  it("avvisa il responsabile una volta sola quando entra in scadenza, e di nuovo quando scade", async () => {
    await controllaScadenze(comm);
    expect(await avvisiDi(comm)).toEqual([]);

    ambiente.oggi = "2026-12-27";
    await controllaScadenze(comm);
    await controllaScadenze(comm);
    expect(await avvisiDi(comm)).toEqual(["Preventivo PV-2026-001 in scadenza tra 2 giorni (da emettere)"]);

    ambiente.oggi = "2026-12-30";
    await controllaScadenze(comm);
    expect(await avvisiDi(comm)).toHaveLength(2);
    expect((await avvisiDi(comm))[1]).toBe("Preventivo PV-2026-001 scaduto da 1 giorno (da emettere)");
  });

  it("controlla solo i preventivi di chi sta usando il gestionale", async () => {
    ambiente.oggi = "2026-12-30";
    await controllaScadenze(tec);
    expect(await avvisiDi(comm)).toEqual([]);
  });

  it("un preventivo accettato non genera alert", async () => {
    await db.update(preventivi).set({ stato: "Accettato" });
    ambiente.oggi = "2026-12-30";
    await controllaScadenze(comm);
    expect(await avvisiDi(comm)).toEqual([]);
  });

  it("spostando la scadenza in avanti l'alert riparte da capo", async () => {
    ambiente.oggi = "2026-12-30";
    await controllaScadenze(comm);
    const p = await ilPreventivo();
    // #61: il preventivo è scaduto, quindi la nuova data la decide il CEO
    ambiente.io = await aggiungiPersona(db, "N. Bartoli", "ceo");
    await salvaScadenza(modulo({ id: p.id, scadenza: "2027-01-31", promemoriaGiorni: 3, priorita: "Media", notaScadenza: "", aggiornatoIl: p.aggiornatoIl.toISOString() }));
    expect((await ilPreventivo()).avvisoScadenza).toBe("");
  });
});
