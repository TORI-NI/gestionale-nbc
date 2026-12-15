import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienti } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// Le azioni girano davvero (ruoli, campi, transazioni); cambiano solo connessione e persona collegata.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { creaCliente, salvaDatiFiscali } = await import("./commerciale");

let db: DbProva;
let persone: Record<"comm" | "comm2" | "tec" | "amm", Persona>;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const PIVA = "01234567897";
const CF = "RSSMRA80A01H501U";
// #39: oltre ai dati fiscali servono telefono, indirizzo e (per le aziende) SDI o PEC
const contatti = { telefono: "055 123456", indirizzo: "Via Roma 1, Firenze", canale: "Telefono" };
const azienda = { tipo: "Azienda", nome: "Prova Srl", email: "prova@esempio.it", piva: PIVA, sdi: "M5UXCR1", ...contatti };
const privato = { tipo: "Privato", nome: "Mario Rossi", email: "mario@esempio.it", codiceFiscale: CF, ...contatti };
const tutti = () => db.select().from(clienti).orderBy(clienti.id);

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    comm2: await aggiungiPersona(db, "S. Verdi", "comm"),
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
    amm: await aggiungiPersona(db, "A. Conti", "amm"),
  };
  come("comm");
}, 60_000);

describe("anagrafica clienti senza doppioni (#47)", () => {
  it("salva partita IVA e codice fiscale puliti (maiuscolo, senza spazi né prefisso IT)", async () => {
    expect((await creaCliente(modulo({ ...azienda, piva: " IT 012 345 678 97" }))).ok).toBe(true);
    expect((await creaCliente(modulo({ ...privato, codiceFiscale: "rssmra80a01h501u" }))).ok).toBe(true);
    const [a, p] = await tutti();
    expect(a.piva).toBe(PIVA);
    expect(p.codiceFiscale).toBe(CF);
  });

  it("stessa partita IVA: bloccato, con il nome del cliente esistente e il link alla sua scheda", async () => {
    await creaCliente(modulo(azienda));
    const r = await creaCliente(modulo({ ...azienda, nome: "Altro nome Spa", email: "altro@esempio.it" }));
    expect(r.ok).toBe(false);
    expect(r.messaggio).toBe(`Esiste già il cliente Prova Srl (CL-00001) con la partita IVA ${PIVA}. Il cliente non è stato salvato.`);
    expect(r.link).toEqual({ href: "/clienti/CL-00001", testo: "Apri CL-00001" });
    expect(await tutti()).toHaveLength(1);
  });

  it("stesso codice fiscale: bloccato con avviso", async () => {
    await creaCliente(modulo(privato));
    const r = await creaCliente(modulo({ ...privato, codiceFiscale: "rssmra 80a01 h501u" }));
    expect(r.ok).toBe(false);
    expect(r.messaggio).toContain(`Esiste già il cliente Mario Rossi (CL-00001) con il codice fiscale ${CF}`);
    expect(await tutti()).toHaveLength(1);
  });

  it("codice fiscale di un'azienda uguale alla partita IVA di un altro cliente: bloccato", async () => {
    await creaCliente(modulo(azienda));
    const r = await creaCliente(modulo({ ...azienda, nome: "Ditta X", email: "x@esempio.it", piva: "12345678903", codiceFiscale: PIVA }));
    expect(r.ok).toBe(false);
    expect(r.messaggio).toContain("Prova Srl (CL-00001)");
  });

  it("omonimi ammessi: stesso nome con dati fiscali diversi si salva senza avvisi", async () => {
    await creaCliente(modulo(privato));
    const r = await creaCliente(modulo({ ...privato, codiceFiscale: "MRTMTT25D09F205Z" }));
    expect(r).toMatchObject({ ok: true, messaggio: "Cliente aggiunto" });
    expect(await tutti()).toHaveLength(2);
  });

  it("campi fiscali lasciati vuoti (CF per le aziende, P.IVA per i privati): nessun blocco tra loro", async () => {
    expect((await creaCliente(modulo(azienda))).ok).toBe(true);
    expect((await creaCliente(modulo({ ...azienda, nome: "Altra Srl", email: "b@esempio.it", piva: "12345678903" }))).ok).toBe(true);
    expect((await creaCliente(modulo(privato))).ok).toBe(true);
    expect((await creaCliente(modulo({ ...privato, nome: "Anna Bianchi", email: "c@esempio.it", codiceFiscale: "MRTMTT25D09F205Z" }))).ok).toBe(true);
    expect(await tutti()).toHaveLength(4);
  });

  it("partita IVA o codice fiscale non validi: messaggio chiaro e nessun salvataggio", async () => {
    for (const piva of ["12345", "ABCDEFGHIJK", "01234567890"]) {
      const r = await creaCliente(modulo({ ...azienda, piva }));
      expect(r.ok, piva).toBe(false);
      expect(r.messaggio).toMatch(/^Partita IVA non valida/);
    }
    for (const codiceFiscale of ["RSSMRA80A01H501A", "RSSMRA80"]) {
      const r = await creaCliente(modulo({ ...privato, codiceFiscale }));
      expect(r.ok, codiceFiscale).toBe(false);
      expect(r.messaggio).toMatch(/^Codice fiscale non valido/);
    }
    expect(await tutti()).toHaveLength(0);
  });

  it("modifica: non si può dare a un cliente la partita IVA di un altro", async () => {
    await creaCliente(modulo(azienda));
    await creaCliente(modulo({ ...azienda, nome: "Seconda Srl", piva: "09876543217" }));
    const [, seconda] = await tutti();
    come("amm");
    const r = await salvaDatiFiscali(modulo({ id: seconda.id, piva: PIVA, sdi: seconda.sdi, aggiornatoIl: seconda.aggiornatoIl.toISOString() }));
    expect(r.ok).toBe(false);
    expect(r.messaggio).toContain("Prova Srl (CL-00001)");
    expect((await db.select().from(clienti).where(eq(clienti.id, seconda.id)))[0].piva).not.toBe(PIVA);
  });

  it("modifica: risalvare un cliente con i suoi stessi dati fiscali non è un doppione", async () => {
    await creaCliente(modulo(azienda));
    const [c] = await tutti();
    come("amm");
    const r = await salvaDatiFiscali(modulo({ id: c.id, piva: c.piva, sdi: "KRRH6B9", aggiornatoIl: c.aggiornatoIl.toISOString() }));
    expect(r).toMatchObject({ ok: true, messaggio: "Anagrafica salvata" });
  });

  it("due commerciali che salvano lo stesso cliente nello stesso istante: ne passa uno solo", async () => {
    const [a, b] = await Promise.all([
      (come("comm"), creaCliente(modulo(azienda))),
      (come("comm2"), creaCliente(modulo({ ...azienda, nome: "Prova Srl bis" }))),
    ]);
    expect([a.ok, b.ok].filter(Boolean)).toHaveLength(1);
    expect(await tutti()).toHaveLength(1);
  });

  it("il database stesso rifiuta due clienti con la stessa partita IVA", async () => {
    await db.insert(clienti).values({ codice: "CL-A", tipo: "Azienda", nome: "A", email: "a@esempio.it", piva: PIVA, responsabileId: persone.comm.id });
    await expect(db.insert(clienti).values({ codice: "CL-B", tipo: "Azienda", nome: "B", email: "b@esempio.it", piva: PIVA, responsabileId: persone.comm.id })).rejects.toThrow();
  });

  it("il tecnico non può creare clienti", async () => {
    come("tec");
    expect((await creaCliente(modulo(azienda))).ok).toBe(false);
  });
});

describe("migrazione 0005 sui dati già presenti", () => {
  const cartella = new URL("../db/migrazioni/", import.meta.url);
  const file = readdirSync(cartella).filter((f) => f.endsWith(".sql")).sort();
  const applica = async (client: PGlite, nome: string) => {
    for (const istruzione of readFileSync(new URL(nome, cartella), "utf8").split("--> statement-breakpoint")) {
      if (istruzione.trim()) await client.exec(istruzione);
    }
  };
  const primaDella0005 = async () => {
    const client = new PGlite();
    for (const f of file.filter((f) => f < "0005")) await applica(client, f);
    return client;
  };
  const migrazione = file.find((f) => f.startsWith("0005"))!;

  it("ripulisce le partite IVA e sposta i codici fiscali scritti nel vecchio campo «Partita IVA / CF»", async () => {
    const client = await primaDella0005();
    await client.exec(`insert into clienti (codice, tipo, nome, email, piva) values
      ('CL-1', 'Azienda', 'A', 'a@esempio.it', 'IT 012.345.678-97'),
      ('CL-2', 'Privato', 'B', 'b@esempio.it', 'rssmra80a01h501u'),
      ('CL-3', 'Privato', 'C', 'c@esempio.it', '')`);
    await applica(client, migrazione);
    const { rows } = await client.query("select codice, piva, codice_fiscale from clienti order by codice");
    expect(rows).toEqual([
      { codice: "CL-1", piva: PIVA, codice_fiscale: "" },
      { codice: "CL-2", piva: "", codice_fiscale: CF },
      { codice: "CL-3", piva: "", codice_fiscale: "" },
    ]);
  }, 60_000);

  it("se nel database ci sono già due clienti con la stessa partita IVA la migrazione si ferma", async () => {
    const client = await primaDella0005();
    await client.exec(`insert into clienti (codice, tipo, nome, email, piva) values
      ('CL-1', 'Azienda', 'A', 'a@esempio.it', '${PIVA}'),
      ('CL-2', 'Azienda', 'B', 'b@esempio.it', 'IT${PIVA}')`);
    await expect(applica(client, migrazione)).rejects.toThrow(/clienti_piva_unica/);
  }, 60_000);
});
