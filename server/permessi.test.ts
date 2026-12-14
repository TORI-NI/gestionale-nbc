import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { notifiche, permessi } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/auth", () => ({ gestisciAccount: () => ({}) }));

const { decidiPermesso, richiediPermesso } = await import("./aziendale");
const { richiestePermesso } = await import("./permessi");

let db: DbProva;
let persone: Record<"tec" | "amm" | "ceo", Persona>;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};

async function nuovaRichiesta() {
  ambiente.io = persone.tec;
  expect(await richiediPermesso(modulo({ tipo: "Ferie (più giorni)", dal: "2026-12-22", al: "2026-12-23", motivo: "Natale" }))).toMatchObject({ ok: true });
  return (await db.select().from(permessi))[0].id;
}

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
    amm: await aggiungiPersona(db, "A. Conti", "amm"),
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
  };
});

describe("chi ha gestito una richiesta di permesso (#10)", () => {
  it("l'elenco mostra il nome di chi ha approvato", async () => {
    const id = await nuovaRichiesta();
    ambiente.io = persone.amm;
    await decidiPermesso(modulo({ id, esito: "Approvato" }));

    const [r] = await richiestePermesso();
    expect(r).toMatchObject({ stato: "Approvato", persona: { nome: "L. Marini" }, decisoDa: { nome: "A. Conti" } });
  });

  it("l'elenco mostra il nome di chi ha rifiutato, anche se è il CEO", async () => {
    const id = await nuovaRichiesta();
    ambiente.io = persone.ceo;
    await decidiPermesso(modulo({ id, esito: "Rifiutato" }));
    expect((await richiestePermesso())[0].decisoDa?.nome).toBe("N. Bartoli");
  });

  it("una richiesta in attesa non ha ancora chi l'ha gestita", async () => {
    await nuovaRichiesta();
    expect((await richiestePermesso())[0]).toMatchObject({ stato: "In attesa", decisoDa: null });
  });

  it("il dipendente vede solo le sue richieste, con chi le ha gestite", async () => {
    const id = await nuovaRichiesta();
    ambiente.io = persone.amm;
    await decidiPermesso(modulo({ id, esito: "Approvato" }));
    expect((await richiestePermesso(persone.tec.id)).map((r) => r.decisoDa?.nome)).toEqual(["A. Conti"]);
    expect(await richiestePermesso(persone.amm.id)).toEqual([]);
  });

  it("l'avviso al dipendente dice chi ha deciso", async () => {
    const id = await nuovaRichiesta();
    ambiente.io = persone.amm;
    await decidiPermesso(modulo({ id, esito: "Rifiutato" }));
    const [avviso] = await db.select().from(notifiche).where(eq(notifiche.staffId, persone.tec.id));
    expect(avviso.testo).toBe("La tua richiesta (Ferie (più giorni), 22/12/2026 → 23/12/2026): rifiutato da A. Conti");
  });
});
