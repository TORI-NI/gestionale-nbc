import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blocchiAccesso, logAttivita, notifiche, registroAccessi, staff } from "@/db/schema";
import { MESSAGGI } from "@/lib/accessi";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({
  db: null as unknown,
  io: null as unknown,
  password: "giusta",
  neon: [] as [string, Record<string, string>][],
  email: [] as unknown[],
}));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("next/navigation", () => ({ redirect: () => {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "cf-connecting-ip": "203.0.113.7" }), cookies: async () => ({ set() {}, delete() {} }) }));
vi.mock("@/lib/attivita", () => ({ segnaAttivita: async () => {}, cancellaAttivita: async () => {} }));
vi.mock("@/lib/email", () => ({ inviaEmail: async (e: unknown) => (ambiente.email.push(e), true) }));
vi.mock("@/lib/auth", () => ({
  auth: () => ({
    signIn: {
      email: async ({ password }: { password: string }) =>
        password === ambiente.password ? { data: { user: { id: "utente" } }, error: null } : { data: null, error: { status: 401 } },
    },
  }),
  gestisciAccount: async (operazione: string, corpo: Record<string, string>) => {
    ambiente.neon.push([operazione, corpo]);
    return {};
  },
}));

const { accedi, richiediSblocco } = await import("./accesso");
const { sbloccaAccount } = await import("./aziendale");

let db: DbProva;
let persone: Record<"tec" | "amm" | "ceo" | "comm", Persona>;
const EMAIL = "lmarini@prova.example";

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const prova = (password: string, email = EMAIL) => accedi(modulo({ email, password }));
const minuti = (n: number) => vi.setSystemTime(new Date(Date.now() + n * 60_000));
const esiti = async () => (await db.select().from(registroAccessi).orderBy(registroAccessi.id)).map((r) => r.esito);

async function bloccaPerSempre(email = EMAIL) {
  for (let i = 0; i < 5; i++) await prova("sbagliata", email);
  minuti(6);
  return prova("sbagliata", email);
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-15T09:00:00Z"));
  db = await creaDbProva();
  ambiente.db = db;
  ambiente.neon = [];
  ambiente.email = [];
  persone = {
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
    amm: await aggiungiPersona(db, "A. Conti", "amm"),
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
    comm: await aggiungiPersona(db, "G. Riva", "comm"),
  };
  await db.update(staff).set({ authUserId: "00000000-0000-4000-8000-000000000001" }).where(eq(staff.id, persone.tec.id));
});
afterEach(() => vi.useRealTimers());

describe("blocco dopo 5 tentativi (#63)", () => {
  it("dopo 5 password sbagliate anche quella giusta non entra per 5 minuti", async () => {
    for (let i = 0; i < 4; i++) expect(await prova("sbagliata")).toMatchObject({ ok: false, messaggio: MESSAGGI.errate });
    expect(await prova("sbagliata")).toMatchObject({ ok: false, messaggio: MESSAGGI.temporaneo });
    minuti(4);
    expect(await prova("giusta")).toMatchObject({ ok: false, messaggio: MESSAGGI.temporaneo });
    minuti(1.1);
    expect(await prova("giusta")).toMatchObject({ ok: true, vai: "/" });
    expect(await db.select().from(blocchiAccesso)).toEqual([]);
  });

  it("un nuovo errore entro 15 minuti dalla fine del blocco lo rende permanente, anche su Neon Auth", async () => {
    expect(await bloccaPerSempre()).toMatchObject({ ok: false, messaggio: MESSAGGI.permanente, sblocco: true });
    minuti(60 * 24);
    expect(await prova("giusta")).toMatchObject({ ok: false, sblocco: true });
    expect(ambiente.neon).toEqual([["ban-user", { userId: "00000000-0000-4000-8000-000000000001" }]]);
  });

  it("un accesso riuscito azzera i tentativi", async () => {
    for (let i = 0; i < 4; i++) await prova("sbagliata");
    await prova("giusta");
    for (let i = 0; i < 4; i++) expect(await prova("sbagliata")).toMatchObject({ messaggio: MESSAGGI.errate });
  });

  it("un'email che non esiste riceve le stesse risposte", async () => {
    expect(await bloccaPerSempre("nessuno@prova.example")).toMatchObject({ messaggio: MESSAGGI.permanente, sblocco: true });
    expect(await richiediSblocco(modulo({ email: "nessuno@prova.example" }))).toMatchObject({ ok: true, messaggio: MESSAGGI.richiesta });
    expect(await db.select().from(notifiche)).toEqual([]);
  });

  it("il registro accessi annota errori, blocchi e accessi, con l'indirizzo IP", async () => {
    await bloccaPerSempre();
    await prova("giusta", "aconti@prova.example");
    expect(await esiti()).toEqual([...Array(5).fill("Password errata"), "Blocco temporaneo", "Password errata", "Blocco permanente", "Accesso"]);
    const [prima] = await db.select().from(registroAccessi).limit(1);
    expect(prima).toMatchObject({ email: EMAIL, staffId: persone.tec.id, ip: "203.0.113.7" });
  });
});

describe("richiesta di sblocco e pulsante «Sblocca» (#63)", () => {
  it("«Sblocca» è rifiutato senza richiesta e accettato dopo", async () => {
    await bloccaPerSempre();
    ambiente.io = persone.amm;
    expect(await sbloccaAccount(modulo({ id: persone.tec.id }))).toMatchObject({ ok: false });

    ambiente.io = null;
    expect(await richiediSblocco(modulo({ email: EMAIL }))).toMatchObject({ ok: true, messaggio: MESSAGGI.richiesta });

    ambiente.io = persone.amm;
    expect(await sbloccaAccount(modulo({ id: persone.tec.id }))).toMatchObject({ ok: true });
    expect(await prova("giusta")).toMatchObject({ ok: true });
    expect(ambiente.neon.map(([op]) => op)).toEqual(["ban-user", "unban-user", "revoke-user-sessions"]);
    const sblocco = (await db.select().from(registroAccessi).where(eq(registroAccessi.esito, "Sblocco")))[0];
    expect(sblocco.nota).toBe("Sbloccato da A. Conti");
    expect((await db.select().from(logAttivita))[0].azione).toBe("Account di L. Marini sbloccato: può di nuovo accedere");
  });

  it("la richiesta avvisa CEO e Amministrazione con notifica ed email", async () => {
    await bloccaPerSempre();
    await richiediSblocco(modulo({ email: EMAIL }));
    const avvisati = await db.select().from(notifiche);
    expect(avvisati.map((n) => n.staffId).sort()).toEqual([persone.amm.id, persone.ceo.id].sort());
    expect(avvisati[0]).toMatchObject({ testo: "Richiesta di sblocco account da L. Marini", href: "/hr?tab=accessi" });
    expect(ambiente.email).toEqual([expect.objectContaining({ a: expect.arrayContaining(["aconti@prova.example", "nbartoli@prova.example"]), rispondiA: EMAIL })]);
  });

  it("una sola richiesta ogni 15 minuti", async () => {
    await bloccaPerSempre();
    await richiediSblocco(modulo({ email: EMAIL }));
    minuti(10);
    await richiediSblocco(modulo({ email: EMAIL }));
    expect(await db.select().from(notifiche)).toHaveLength(2);
    minuti(6);
    await richiediSblocco(modulo({ email: EMAIL }));
    expect(await db.select().from(notifiche)).toHaveLength(4);
  });

  it("un account solo bloccato per 5 minuti non si chiede né si sblocca", async () => {
    for (let i = 0; i < 5; i++) await prova("sbagliata");
    await richiediSblocco(modulo({ email: EMAIL }));
    expect(await db.select().from(notifiche)).toEqual([]);
    ambiente.io = persone.ceo;
    expect(await sbloccaAccount(modulo({ id: persone.tec.id }))).toMatchObject({ ok: false });
  });

  it("solo CEO e Amministrazione possono sbloccare", async () => {
    await bloccaPerSempre();
    await richiediSblocco(modulo({ email: EMAIL }));
    ambiente.io = persone.comm;
    expect(await sbloccaAccount(modulo({ id: persone.tec.id }))).toMatchObject({ ok: false, messaggio: "Il tuo ruolo non può eseguire questa operazione." });
  });
});
