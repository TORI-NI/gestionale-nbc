import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, logAttivita, movimenti, ordineRighe, ordini } from "@/db/schema";
import { statoCliente } from "@/lib/cliente";
import { CODICI_MAGAZZINO, type CodiceMagazzino } from "@/lib/dominio";
import { tipoAttivita } from "@/lib/log";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";
import { FRASI_LOG } from "@/test/frasi-log";

const ambiente = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { contaClienti, elencoClienti, elencoGiacenze, elencoLog, elencoMovimenti, inventarioMagazzino } = await import("./elenchi");
const { fabbisogno, giacenzeMagazzini, riepilogoMagazzino } = await import("./magazzino");

let db: DbProva;
let mag: Persona;

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  mag = await aggiungiPersona(db, "G. Russo", "mag");
});

const TUTTO = { q: "", cat: "", scorta: false, archiviati: false } as const;
const codici = (r: { righe: { codice: string }[] }) => r.righe.map((a) => a.codice);

describe("giacenze: filtri e pagine fatti dal database", () => {
  beforeEach(async () => {
    await db.insert(articoli).values([
      { codice: "GPU-4070", nome: "NVIDIA RTX 4070 Super", tipo: "Componente", costo: 520, prezzo: 659, qty: 1, soglia: 2, ean: "8001234567897" },
      { codice: "GPU-5080", nome: "ASUS RTX 5080", tipo: "Componente", costo: 900, prezzo: 1199, qty: 6, soglia: 2 },
      { codice: "MON-27", nome: "Monitor 27 100%_sRGB", tipo: "Periferica", costo: 150, prezzo: 249, qty: 9, soglia: 2 },
      { codice: "OLD-1", nome: "RTX 2060 usata", tipo: "Componente", costo: 1, prezzo: 2, qty: 0, soglia: 0, attivo: false },
      { codice: "SRV", nome: "Montaggio RTX", tipo: "Servizio", costo: 0, prezzo: 80, qty: 0, soglia: 0 },
    ]);
  });

  it("cerca per codice, nome o codice a barre, con le parole in qualunque ordine", async () => {
    expect(codici(await elencoGiacenze({ ...TUTTO, q: "rtx" }))).toEqual(["GPU-5080", "GPU-4070"]);
    expect(codici(await elencoGiacenze({ ...TUTTO, q: "5080 asus" }))).toEqual(["GPU-5080"]);
    expect(codici(await elencoGiacenze({ ...TUTTO, q: "mon-" }))).toEqual(["MON-27"]);
    expect(codici(await elencoGiacenze({ ...TUTTO, q: "8001234" }))).toEqual(["GPU-4070"]);
  });

  it("percento e trattino basso si cercano come sono scritti", async () => {
    expect(codici(await elencoGiacenze({ ...TUTTO, q: "100%_" }))).toEqual(["MON-27"]);
    expect(codici(await elencoGiacenze({ ...TUTTO, q: "%" }))).toEqual(["MON-27"]);
  });

  it("categoria, sotto scorta e archiviati si combinano; i servizi non compaiono mai", async () => {
    expect(codici(await elencoGiacenze({ ...TUTTO, cat: "Periferica" }))).toEqual(["MON-27"]);
    expect(codici(await elencoGiacenze({ ...TUTTO, scorta: true }))).toEqual(["GPU-4070"]);
    expect(codici(await elencoGiacenze({ ...TUTTO, q: "rtx", archiviati: true }))).toEqual(["GPU-5080", "GPU-4070", "OLD-1"]);
    expect(await elencoGiacenze({ ...TUTTO, cat: "Periferica", scorta: true })).toMatchObject({ righe: [], totale: 0 });
  });

  it("ogni articolo sta in una sola pagina, anche con nomi uguali", async () => {
    await db.insert(articoli).values(Array.from({ length: 57 }, (_, i) => ({ codice: `CAV-${i}`, nome: "Cavo", tipo: "Componente" as const, costo: 1, prezzo: 2 })));
    const pagine = await Promise.all(["1", "2", "3"].map((p) => elencoGiacenze(TUTTO, p)));
    expect(pagine.map((p) => p.righe.length)).toEqual([25, 25, 10]);
    expect(pagine[0]).toMatchObject({ totale: 60, pagine: 3 });
    expect(new Set(pagine.flatMap(codici)).size).toBe(60);
  });
});

describe("inventario di un magazzino", () => {
  const muovi = (codice: string, delta: number, causale: string, ordineId?: number) => db.insert(movimenti).values({ articoloCodice: codice, delta, causale, ordineId, staffId: mag.id });
  const tutti = { q: "", cat: "", stato: "" } as const;
  const apri = async (m: CodiceMagazzino, f: Partial<Parameters<typeof inventarioMagazzino>[2]> = {}) => inventarioMagazzino(m, (await fabbisogno(db as never)).get(m)!, { ...tutti, ...f });

  beforeEach(async () => {
    await db.insert(articoli).values([
      { codice: "RAM", nome: "RAM 32 GB", tipo: "Componente", costo: 100, prezzo: 129, qty: 10 },
      { codice: "SSD", nome: "SSD 2 TB", tipo: "Componente", costo: 80, prezzo: 119, qty: 4 },
      { codice: "MON", nome: "Monitor 27", tipo: "Periferica", costo: 150, prezzo: 249, qty: 0 },
      { codice: "SRV", nome: "Assemblaggio", tipo: "Servizio", costo: 0, prezzo: 80 },
    ]);
    const [c] = await db.insert(clienti).values({ codice: "CL-1", tipo: "Azienda", nome: "Cliente", email: "c@prova.example", responsabileId: mag.id }).returning();
    const [qui, la, fatto] = await db
      .insert(ordini)
      .values([
        { codice: "OC-1", clienteId: c.id, titolo: "Nel Centrale" },
        { codice: "OC-2", clienteId: c.id, titolo: "A Firenze" },
        { codice: "OC-3", clienteId: c.id, titolo: "Già prelevato", prelevatoIl: new Date() },
      ])
      .returning();
    await muovi("RAM", -3, "Trasferimento a NEG-FI per OC-2", la.id);
    await muovi("RAM", 3, "[NEG-FI] Trasferimento da CENTRALE per OC-2", la.id);
    await muovi("SSD", 1, "[SCONOSCIUTO] Codice che non è un magazzino");
    await db.insert(ordineRighe).values([
      { ordineId: qui.id, articoloCodice: "RAM", descrizione: "RAM", qty: 2 },
      { ordineId: la.id, articoloCodice: "RAM", descrizione: "RAM", qty: 4 },
      { ordineId: la.id, articoloCodice: "MON", descrizione: "Monitor", qty: 1 },
      { ordineId: la.id, articoloCodice: "SRV", descrizione: "Assemblaggio", qty: 1 },
      { ordineId: la.id, articoloCodice: null, descrizione: "Voce a mano", qty: 5, servizio: false },
      { ordineId: fatto.id, articoloCodice: "SSD", descrizione: "SSD", qty: 9 },
    ]);
  });

  it("mostra solo quello che c'è o che serve lì, non tutto il catalogo a zero", async () => {
    const fi = await apri("NEG-FI");
    expect(fi.righe.map((r) => [r.codice, r.giacenze.get("NEG-FI"), r.servono])).toEqual([["RAM", 3, 4], ["MON", 0, 1]]);
    expect(codici(await apri("NEG-PO"))).toEqual([]);
    expect(codici(await apri("CENTRALE"))).toEqual(["RAM", "SSD"]);
    expect(codici(await apri("NEG-PO", { stato: "catalogo" }))).toEqual(["RAM", "SSD", "MON"]);
  });

  it("filtra per testo, categoria e pezzi mancanti agli ordini", async () => {
    expect(codici(await apri("NEG-FI", { stato: "mancanti" }))).toEqual(["RAM", "MON"]);
    expect(codici(await apri("NEG-FI", { stato: "mancanti", cat: "Periferica" }))).toEqual(["MON"]);
    expect(codici(await apri("CENTRALE", { stato: "mancanti" }))).toEqual([]);
    expect(codici(await apri("CENTRALE", { q: "ssd" }))).toEqual(["SSD"]);
  });

  it("i numeri del riquadro sono quelli dell'inventario", async () => {
    const servono = await fabbisogno(db as never);
    const numeri = async (m: CodiceMagazzino) => riepilogoMagazzino(db as never, m, servono.get(m)!);
    expect(await numeri("CENTRALE")).toMatchObject({ articoli: 2, pezzi: 11, valore: 1020, servono: 2, mancano: 0 });
    expect(await numeri("NEG-FI")).toMatchObject({ articoli: 1, pezzi: 3, valore: 300, servono: 5, mancano: 2 });
    expect(await numeri("NEG-PO")).toMatchObject({ articoli: 0, pezzi: 0, valore: 0, servono: 0, mancano: 0 });
  });

  it("il database conta come la regola dei movimenti (lib/magazzini.ts)", async () => {
    const giacenze = await giacenzeMagazzini(db as never, ["RAM", "SSD", "MON"]);
    const servono = new Map<string, number>();
    for (const m of CODICI_MAGAZZINO) {
      const attesi = [...giacenze.values()].map((g) => g.get(m)!);
      expect(await riepilogoMagazzino(db as never, m, servono)).toMatchObject({ articoli: attesi.filter((n) => n > 0).length, pezzi: attesi.reduce((a, b) => a + b, 0) });
    }
  });

  it("i movimenti si cercano per articolo, causale o persona", async () => {
    expect((await elencoMovimenti("")).totale).toBe(3);
    expect((await elencoMovimenti("ram firenze")).totale).toBe(0);
    expect((await elencoMovimenti("32 gb neg-fi")).totale).toBe(2);
    expect((await elencoMovimenti("russo ssd")).righe.map((m) => m.articolo)).toEqual(["SSD 2 TB"]);
  });
});

describe("clienti: lo stato calcolato dal database", () => {
  it("è lo stesso della scheda, per aziende e privati, completi o no", async () => {
    const base = { email: "x@prova.example", responsabileId: mag.id, telefono: "055 1", indirizzo: "Via 1" };
    await db.insert(clienti).values([
      { ...base, codice: "A1", tipo: "Azienda", nome: "Completa Srl", piva: "01234567890", sdi: "ABCDEFG" },
      { ...base, codice: "A2", tipo: "Azienda", nome: "Senza SDI Srl", piva: "01234567891" },
      { ...base, codice: "P1", tipo: "Privato", nome: "Completo", codiceFiscale: "RSSMRA80A01H501U" },
      { ...base, codice: "P2", tipo: "Privato", nome: "Solo partita IVA", piva: "01234567892", sdi: "ABCDEFG" },
      { ...base, codice: "P3", tipo: "Privato", nome: "Senza telefono", telefono: " ", codiceFiscale: "RSSMRA80A01H501V" },
      { ...base, codice: "D1", tipo: "Azienda", nome: "Fermo Srl", disattivatoIl: new Date() },
      { ...base, codice: "X1", tipo: "Azienda", nome: "In archivio Srl", archiviatoIl: new Date() },
    ]);
    const tutti = await db.select().from(clienti);
    for (const stato of ["Attivo", "Da completare", "Disattivato"] as const) {
      const attesi = tutti.filter((c) => !c.archiviatoIl && statoCliente(c) === stato).map((c) => c.codice).sort();
      expect(codici(await elencoClienti({ q: "", stato, archiviati: false })).sort()).toEqual(attesi);
      expect((await contaClienti())[stato]).toBe(attesi.length);
    }
    expect(await contaClienti()).toMatchObject({ tutti: 6, archiviati: 1 });
    expect(codici(await elencoClienti({ q: "", archiviati: true }))).toEqual(["X1"]);
    expect(codici(await elencoClienti({ q: "srl senza", archiviati: false }))).toEqual(["A2"]);
  });
});

describe("log: il filtro per tipo", () => {
  it("nel database dà gli stessi tipi che si vedono nelle righe", async () => {
    await db.insert(logAttivita).values(FRASI_LOG.map(([azione]) => ({ staffId: mag.id, nome: mag.nome, ruolo: mag.ruolo, azione })));
    for (const tipo of new Set(FRASI_LOG.map(([, t]) => t))) {
      const attese = FRASI_LOG.filter(([, t]) => t === tipo).map(([a]) => a);
      const trovate = (await elencoLog({ archiviate: false, q: "", tipo })).righe.map((r) => r.azione);
      expect([...trovate].sort()).toEqual([...attese].sort());
      expect(trovate.every((a) => tipoAttivita(a).tipo === tipo)).toBe(true);
    }
  });

  it("persona, giorni e testo si sommano; l'archivio è a parte", async () => {
    const ceo = await aggiungiPersona(db, "N. Bartoli", "ceo");
    const riga = (p: Persona, azione: string, giorno: string) => ({ staffId: p.id, nome: p.nome, ruolo: p.ruolo, azione, creatoIl: new Date(`${giorno}T10:00:00Z`) });
    await db.insert(logAttivita).values([riga(mag, "Articolo aggiunto", "2026-12-01"), riga(ceo, "Articolo aggiunto", "2026-12-02"), riga(ceo, "Trattativa creata", "2026-12-03")]);
    const conta = async (f: Partial<Parameters<typeof elencoLog>[0]>) => (await elencoLog({ archiviate: false, q: "", ...f })).totale;
    expect(await conta({})).toBe(3);
    expect(await conta({ staffId: ceo.id })).toBe(2);
    expect(await conta({ q: "bartoli articolo" })).toBe(1);
    expect(await conta({ dal: new Date("2026-12-02T00:00:00Z"), prima: new Date("2026-12-03T00:00:00Z") })).toBe(1);
    await db.update(logAttivita).set({ archiviatoIl: new Date() }).where(eq(logAttivita.azione, "Trattativa creata"));
    expect(await conta({})).toBe(2);
    expect(await conta({ archiviate: true })).toBe(1);
  });
});
