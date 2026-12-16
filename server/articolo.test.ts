import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, clienti, movimenti, ordini } from "@/db/schema";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

const ambiente = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));

const { schedaArticolo } = await import("./articolo");

let db: DbProva;

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  await db.insert(articoli).values([
    { codice: "GPU-4070S", nome: "NVIDIA RTX 4070 Super", tipo: "Componente", costo: 520, prezzo: 659, qty: 3, soglia: 2 },
    { codice: "RAM-32", nome: "Kit RAM DDR5 32 GB", tipo: "Componente", costo: 95, prezzo: 135, qty: 8, soglia: 4 },
    { codice: "SRV-BUILD", nome: "Assemblaggio", tipo: "Servizio", costo: 0, prezzo: 80, qty: 0, soglia: 0 },
  ]);
});

describe("scheda articolo (#28)", () => {
  it("mostra solo i movimenti dell'articolo, dal più recente, con chi e ordine collegato", async () => {
    const mag = await aggiungiPersona(db, "G. Russo", "mag");
    const [c] = await db.insert(clienti).values({ codice: "CL-1", tipo: "Azienda", nome: "Cliente", email: "c@prova.example", responsabileId: mag.id }).returning();
    const [o] = await db.insert(ordini).values({ codice: "OC-410", clienteId: c.id, titolo: "Upgrade" }).returning();
    await db.insert(movimenti).values([
      { articoloCodice: "GPU-4070S", delta: 5, causale: "Carico iniziale", staffId: mag.id },
      { articoloCodice: "RAM-32", delta: -1, causale: "Altro articolo", staffId: mag.id },
      { articoloCodice: "GPU-4070S", delta: -2, causale: "Prelievo per OC-410", staffId: mag.id, ordineId: o.id },
    ]);

    const s = await schedaArticolo("GPU-4070S");

    expect(s?.articolo.nome).toBe("NVIDIA RTX 4070 Super");
    expect(s?.movimenti.righe.map((m) => m.causale)).toEqual(["Prelievo per OC-410", "Carico iniziale"]);
    expect(s?.movimenti.righe[0]).toMatchObject({ delta: -2, chi: "G. Russo", ordine: "OC-410" });
    expect(s?.movimenti.righe[1].ordine).toBeNull();
    expect(s?.entrate).toBe(5);
    expect(s?.uscite).toBe(2);
  });

  it("un articolo senza movimenti ha l'elenco vuoto e totali a zero", async () => {
    const s = await schedaArticolo("RAM-32");
    expect(s).toMatchObject({ movimenti: { righe: [], totale: 0 }, entrate: 0, uscite: 0 });
  });

  it("un codice inesistente o un servizio non ha scheda", async () => {
    expect(await schedaArticolo("NON-ESISTE")).toBeNull();
    expect(await schedaArticolo("SRV-BUILD")).toBeNull();
  });
});
