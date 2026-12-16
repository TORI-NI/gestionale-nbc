import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienti, ordini, storico } from "@/db/schema";
import { percorsoCliente } from "@/lib/link-cliente";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("server-only", () => ({}));

const { creaLinkCliente, rigeneraLinkCliente, salvaNotaCliente } = await import("./link-cliente");
const { ordinePubblico } = await import("./pubblico");

let db: DbProva;
let comm: Persona;
let mag: Persona;
let tec: Persona;
let ordineId: number;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const lOrdine = async () => (await db.select().from(ordini).where(eq(ordini.id, ordineId)))[0];
const vista = async (segreto: string, codice = "OC-2026-014") => ordinePubblico(db as never, codice, segreto);

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  comm = (await aggiungiPersona(db, "M. Bianchi", "comm")) as unknown as Persona;
  mag = (await aggiungiPersona(db, "G. Russo", "mag")) as unknown as Persona;
  tec = (await aggiungiPersona(db, "L. Marini", "tec")) as unknown as Persona;
  ambiente.io = comm;
  const [c] = await db.insert(clienti).values({ codice: "CL-00001", tipo: "Azienda", nome: "Alfa Demo Srl", email: "alfa@prova.example", responsabileId: comm.id }).returning();
  const [o] = await db
    .insert(ordini)
    .values({ codice: "OC-2026-014", clienteId: c.id, titolo: "Workstation grafica", stato: "In assemblaggio", tecnicoId: tec.id, noteTecniche: "Attenzione: alimentatore difettoso, segreto interno" })
    .returning();
  ordineId = o.id;
}, 60_000);

describe("link pubblico per il cliente (#106)", () => {
  it("si crea un codice segreto lungo e casuale, scritto nello storico", async () => {
    expect(await creaLinkCliente(modulo({ id: ordineId }))).toMatchObject({ ok: true });
    const o = await lOrdine();
    expect(o.codicePubblico).toMatch(/^[A-Za-z0-9_-]{32}$/);
    const [nota] = await db.select().from(storico).where(eq(storico.ordineId, ordineId));
    expect(nota.testo).toBe("Creato il link per il cliente");
    expect(percorsoCliente(o.codice, o.codicePubblico!)).toBe(`/segui/OC-2026-014?c=${o.codicePubblico}`);
  });

  it("con il codice giusto il cliente vede il suo ordine e il passo attuale", async () => {
    await creaLinkCliente(modulo({ id: ordineId }));
    const v = await vista((await lOrdine()).codicePubblico!);
    expect(v).toMatchObject({ codice: "OC-2026-014", titolo: "Workstation grafica", cliente: "Alfa Demo Srl", stato: "In assemblaggio", concluso: false });
    expect(v!.passi.filter((p) => p.fatto).map((p) => p.nome)).toEqual(["Ordine confermato", "Preso in carico", "In assemblaggio"]);
  });

  it("codice sbagliato, mancante, ordine diverso o link mai creato: sempre «non trovato»", async () => {
    expect(await vista("")).toBeNull();
    expect(await vista("a".repeat(32))).toBeNull();
    await creaLinkCliente(modulo({ id: ordineId }));
    const giusto = (await lOrdine()).codicePubblico!;
    expect(await vista(giusto.slice(0, 31) + (giusto.endsWith("A") ? "B" : "A"))).toBeNull();
    expect(await vista(giusto, "OC-2026-999")).toBeNull();
    expect(await vista("' or 1=1 --")).toBeNull();
  });

  it("la pagina pubblica non mostra note tecniche né nomi dei dipendenti", async () => {
    await creaLinkCliente(modulo({ id: ordineId }));
    const testo = JSON.stringify(await vista((await lOrdine()).codicePubblico!));
    expect(testo).not.toContain("segreto interno");
    expect(testo).not.toContain("Marini");
    expect(testo).not.toContain("Bianchi");
  });

  it("rigenerare il link spegne quello vecchio", async () => {
    await creaLinkCliente(modulo({ id: ordineId }));
    const vecchio = (await lOrdine()).codicePubblico!;
    ambiente.io = mag;
    expect(await rigeneraLinkCliente(modulo({ id: ordineId }))).toMatchObject({ ok: true });
    const nuovo = (await lOrdine()).codicePubblico!;
    expect(nuovo).not.toBe(vecchio);
    expect(await vista(vecchio)).toBeNull();
    expect(await vista(nuovo)).not.toBeNull();
  });

  it("il tecnico non può creare o rigenerare il link", async () => {
    ambiente.io = tec;
    expect(await creaLinkCliente(modulo({ id: ordineId }))).toMatchObject({ ok: false });
    expect((await lOrdine()).codicePubblico).toBeNull();
  });

  it("quando è spedito mostra corriere e tracking", async () => {
    await creaLinkCliente(modulo({ id: ordineId }));
    await db.update(ordini).set({ stato: "Pronto / Spedito", corriere: "BRT", tracking: "084922017735" }).where(eq(ordini.id, ordineId));
    const v = await vista((await lOrdine()).codicePubblico!);
    expect(v).toMatchObject({ stato: "Spedito", concluso: true, spedizione: { corriere: "BRT", tracking: "084922017735" } });
  });
});

describe("nota per il cliente (#106)", () => {
  it("si scrive dal gestionale e il cliente la vede, anche in cronologia", async () => {
    await creaLinkCliente(modulo({ id: ordineId }));
    expect(await salvaNotaCliente(modulo({ id: ordineId, nota: "La scheda video arriva venerdì" }))).toMatchObject({ ok: true, messaggio: "Nota per il cliente salvata" });
    const v = await vista((await lOrdine()).codicePubblico!);
    expect(v!.nota).toBe("La scheda video arriva venerdì");
    expect(v!.cronologia.map((c) => c.testo)).toContain("Nuovo messaggio da NB Computers");
  });

  it("lasciandola vuota si toglie", async () => {
    await creaLinkCliente(modulo({ id: ordineId }));
    await salvaNotaCliente(modulo({ id: ordineId, nota: "Prova" }));
    expect(await salvaNotaCliente(modulo({ id: ordineId, nota: "" }))).toMatchObject({ ok: true, messaggio: "Nota per il cliente tolta" });
    const o = await lOrdine();
    expect([o.notaCliente, o.notaClienteIl]).toEqual(["", null]);
    expect((await vista(o.codicePubblico!))!.nota).toBeNull();
  });

  it("massimo 500 caratteri, e il tecnico non può scriverla", async () => {
    expect(await salvaNotaCliente(modulo({ id: ordineId, nota: "x".repeat(501) }))).toMatchObject({ ok: false });
    ambiente.io = tec;
    expect(await salvaNotaCliente(modulo({ id: ordineId, nota: "Ciao" }))).toMatchObject({ ok: false });
    expect((await lOrdine()).notaCliente).toBe("");
  });
});
