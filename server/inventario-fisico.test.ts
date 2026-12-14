import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, movimenti } from "@/db/schema";
import { giorno, oggi } from "@/lib/formato";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { confermaInventarioFisico } = await import("./inventario");

let db: DbProva;
let mag: Persona;

type Riga = { codice: string; sistema: number; contati: number };
const conferma = (righe: Riga[] | string) => {
  const fd = new FormData();
  fd.set("righe", typeof righe === "string" ? righe : JSON.stringify(righe));
  return confermaInventarioFisico(fd);
};
const giacenze = async () => Object.fromEntries((await db.select().from(articoli)).map((a) => [a.codice, a.qty]));

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  mag = await aggiungiPersona(db, "G. Russo", "mag");
  ambiente.io = mag;
  await db.insert(articoli).values([
    { codice: "RAM-32", nome: "Kit RAM DDR5", tipo: "Componente", costo: 95, prezzo: 135, qty: 8, soglia: 2 },
    { codice: "GPU", nome: "RTX 4070", tipo: "Componente", costo: 520, prezzo: 659, qty: 2, soglia: 1 },
    { codice: "SSD", nome: "SSD 2 TB", tipo: "Componente", costo: 100, prezzo: 159, qty: 5, soglia: 1 },
    { codice: "SRV", nome: "Assemblaggio", tipo: "Servizio", costo: 0, prezzo: 80, qty: 0, soglia: 0 },
  ]);
});

describe("conferma dell'inventario fisico (#27)", () => {
  it("porta le giacenze ai pezzi contati con un movimento per ogni differenza", async () => {
    const esito = await conferma([
      { codice: "RAM-32", sistema: 8, contati: 7 },
      { codice: "GPU", sistema: 2, contati: 2 },
      { codice: "SSD", sistema: 5, contati: 9 },
    ]);
    expect(esito).toMatchObject({ ok: true, messaggio: "Inventario fisico confermato: 2 articoli corretti" });
    expect(await giacenze()).toMatchObject({ "RAM-32": 7, GPU: 2, SSD: 9 });
    const elenco = await db.select().from(movimenti);
    expect(elenco.map((m) => [m.articoloCodice, m.delta])).toEqual([
      ["RAM-32", -1],
      ["SSD", 4],
    ]);
    expect(elenco.every((m) => m.causale === `Inventario fisico del ${giorno(oggi())}` && m.staffId === mag.id)).toBe(true);
  });

  it("senza differenze non registra movimenti", async () => {
    expect(await conferma([{ codice: "GPU", sistema: 2, contati: 2 }])).toMatchObject({ ok: true, messaggio: "Nessuna differenza: le giacenze erano già corrette" });
    expect(await db.select().from(movimenti)).toHaveLength(0);
  });

  it("se nel frattempo una giacenza è cambiata non cambia nulla e dice quale", async () => {
    await db.update(articoli).set({ qty: 1 }).where(eq(articoli.codice, "GPU"));
    const esito = await conferma([
      { codice: "RAM-32", sistema: 8, contati: 7 },
      { codice: "GPU", sistema: 2, contati: 0 },
    ]);
    expect(esito).toEqual({
      ok: false,
      messaggio: "Durante il conteggio è cambiata la giacenza di: RTX 4070 (era 2, ora 1). Ricarica la pagina e ricontrolla questi articoli.",
    });
    expect(await giacenze()).toMatchObject({ "RAM-32": 8, GPU: 1 });
    expect(await db.select().from(movimenti)).toHaveLength(0);
  });

  it("rifiuta articoli inesistenti, servizi e righe ripetute senza cambiare nulla", async () => {
    expect(await conferma([{ codice: "RAM-32", sistema: 8, contati: 1 }, { codice: "NON-ESISTE", sistema: 0, contati: 3 }])).toEqual({
      ok: false,
      messaggio: "Articolo NON-ESISTE non presente in magazzino.",
    });
    expect(await conferma([{ codice: "SRV", sistema: 0, contati: 3 }])).toMatchObject({ ok: false });
    expect(await conferma([{ codice: "GPU", sistema: 2, contati: 1 }, { codice: "GPU", sistema: 2, contati: 0 }])).toMatchObject({ ok: false });
    expect(await giacenze()).toMatchObject({ "RAM-32": 8, GPU: 2, SRV: 0 });
    expect(await db.select().from(movimenti)).toHaveLength(0);
  });

  it("rifiuta quantità negative, elenco vuoto e dati non validi", async () => {
    for (const sbagliato of [[{ codice: "GPU", sistema: 2, contati: -1 }], [], "non json"]) {
      expect(await conferma(sbagliato)).toMatchObject({ ok: false });
    }
    expect(await db.select().from(movimenti)).toHaveLength(0);
  });

  it("solo magazzino e CEO possono confermare", async () => {
    ambiente.io = await aggiungiPersona(db, "L. Marini", "tec");
    expect(await conferma([{ codice: "GPU", sistema: 2, contati: 0 }])).toMatchObject({ ok: false });
    expect((await giacenze()).GPU).toBe(2);
  });
});
