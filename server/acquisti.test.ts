import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { articoli, movimenti, notifiche, richiesteAcquisto, staff } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// Le azioni girano davvero (ruoli, campi, transazioni); cambiano solo connessione e persona collegata.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { decidiAcquisto, richiediAcquisto, segnaArrivato, segnaOrdinata } = await import("./acquisti");

let db: DbProva;
let persone: Record<"ceo" | "comm" | "mag" | "tec" | "amm", Persona>;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const giacenza = async () => (await db.select().from(articoli).where(eq(articoli.codice, "GPU-4070S")))[0].qty;
const richiesta = async () => (await db.select().from(richiesteAcquisto))[0];
const avvisiDi = async (chi: keyof typeof persone) => db.select().from(notifiche).where(eq(notifiche.staffId, persone[chi].id));

async function portaA(stato: "Approvata" | "Ordinata", qty = 5) {
  come("mag");
  await richiediAcquisto(modulo({ codice: "GPU-4070S", qty, nota: "Scorta finita" }));
  const { id } = await richiesta();
  come("amm");
  await decidiAcquisto(modulo({ id, esito: "Approvata" }));
  if (stato === "Ordinata") {
    come("mag");
    await segnaOrdinata(modulo({ id }));
  }
  return id;
}

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    mag: await aggiungiPersona(db, "G. Russo", "mag"),
    tec: await aggiungiPersona(db, "L. Marini", "tec"),
    amm: await aggiungiPersona(db, "A. Conti", "amm"),
  };
  await db.insert(articoli).values([
    { codice: "GPU-4070S", nome: "NVIDIA RTX 4070 Super 12 GB", tipo: "Componente", costo: 520, prezzo: 659, qty: 2, soglia: 2 },
    { codice: "SRV-BUILD", nome: "Assemblaggio", tipo: "Servizio", costo: 60, prezzo: 150, qty: 0, soglia: 0 },
  ]);
});

describe("richiesta di acquisto (#18)", () => {
  it("il magazziniere la crea e CEO e Amministrazione ricevono l'avviso", async () => {
    come("mag");
    const esito = await richiediAcquisto(modulo({ codice: "GPU-4070S", qty: 5, nota: "Scorta finita" }));
    expect(esito).toMatchObject({ ok: true, messaggio: "Richiesta RA-001 inviata per l'approvazione" });
    expect(await richiesta()).toMatchObject({ codice: "RA-001", qty: 5, nota: "Scorta finita", stato: "In attesa", richiedenteId: persone.mag.id });
    expect(await avvisiDi("ceo")).toHaveLength(1);
    expect((await avvisiDi("amm"))[0]).toMatchObject({ href: "/inventario?tab=acquisti" });
    expect(await avvisiDi("mag")).toHaveLength(0);
  });

  it("l'Amministrazione approva e chi l'ha chiesta viene avvisato", async () => {
    await portaA("Approvata");
    expect(await richiesta()).toMatchObject({ stato: "Approvata", decisoDaId: persone.amm.id });
    expect((await avvisiDi("mag"))[0].testo).toContain("RA-001 approvata da A. Conti");
  });

  it("il rifiuto chiede un motivo e una richiesta rifiutata non si può ordinare", async () => {
    come("mag");
    await richiediAcquisto(modulo({ codice: "GPU-4070S", qty: 5 }));
    const { id } = await richiesta();
    come("ceo");
    expect(await decidiAcquisto(modulo({ id, esito: "Rifiutata" }))).toMatchObject({ ok: false, messaggio: "Scrivi il motivo del rifiuto." });
    expect(await decidiAcquisto(modulo({ id, esito: "Rifiutata", motivo: "Budget esaurito" }))).toMatchObject({ ok: true });
    come("mag");
    expect(await segnaOrdinata(modulo({ id }))).toMatchObject({ ok: false });
    expect((await richiesta()).stato).toBe("Rifiutata");
  });

  it("solo i ruoli previsti possono chiedere e decidere", async () => {
    for (const chi of ["tec", "comm", "amm"] as const) {
      come(chi);
      expect(await richiediAcquisto(modulo({ codice: "GPU-4070S", qty: 1 })), chi).toMatchObject({ ok: false, messaggio: "Il tuo ruolo non può eseguire questa operazione." });
    }
    come("mag");
    await richiediAcquisto(modulo({ codice: "GPU-4070S", qty: 1 }));
    const { id } = await richiesta();
    expect(await decidiAcquisto(modulo({ id, esito: "Approvata" }))).toMatchObject({ ok: false });
    expect((await richiesta()).stato).toBe("In attesa");
  });

  it("rifiuta servizi, articoli inesistenti e quantità non valide", async () => {
    come("mag");
    expect(await richiediAcquisto(modulo({ codice: "SRV-BUILD", qty: 1 }))).toMatchObject({ ok: false, messaggio: "Un servizio non si acquista dal fornitore." });
    expect(await richiediAcquisto(modulo({ codice: "NON-ESISTE", qty: 1 }))).toMatchObject({ ok: false });
    expect(await richiediAcquisto(modulo({ codice: "GPU-4070S", qty: 0 }))).toMatchObject({ ok: false, messaggio: "Quantità: minimo 1" });
    expect(await db.select().from(richiesteAcquisto)).toHaveLength(0);
  });
});

describe("arrivo della merce (#19)", () => {
  it("«Segna arrivato» aumenta la giacenza, registra il movimento e avvisa il commerciale", async () => {
    const id = await portaA("Ordinata");
    expect(await giacenza()).toBe(2);
    come("mag");
    expect(await segnaArrivato(modulo({ id, qty: 5 }))).toMatchObject({ ok: true, messaggio: "NVIDIA RTX 4070 Super 12 GB: +5 pz, ora 7 in magazzino" });
    expect(await giacenza()).toBe(7);
    expect(await richiesta()).toMatchObject({ stato: "Arrivata", qtyArrivata: 5 });
    const [m] = await db.select().from(movimenti);
    expect(m).toMatchObject({ articoloCodice: "GPU-4070S", delta: 5, causale: "Arrivo da richiesta RA-001", staffId: persone.mag.id });
    const [avviso] = await avvisiDi("comm");
    expect(avviso.testo).toBe("NVIDIA RTX 4070 Super 12 GB di nuovo disponibile: arrivati 5 pz (RA-001), ora in magazzino 7 pz");
  });

  it("un arrivo parziale carica solo i pezzi ricevuti e lo dice", async () => {
    const id = await portaA("Ordinata", 5);
    come("mag");
    expect(await segnaArrivato(modulo({ id, qty: 3 }))).toMatchObject({ ok: true, messaggio: "NVIDIA RTX 4070 Super 12 GB: +3 pz (ne mancano 2 rispetto alla richiesta)" });
    expect(await giacenza()).toBe(5);
  });

  it("la stessa merce non si carica due volte", async () => {
    const id = await portaA("Ordinata");
    come("mag");
    await segnaArrivato(modulo({ id, qty: 5 }));
    expect(await segnaArrivato(modulo({ id, qty: 5 }))).toMatchObject({ ok: false });
    expect(await giacenza()).toBe(7);
    expect(await db.select().from(movimenti)).toHaveLength(1);
  });

  it("non si segna arrivata una richiesta non ancora ordinata", async () => {
    const id = await portaA("Approvata");
    come("mag");
    expect(await segnaArrivato(modulo({ id, qty: 5 }))).toMatchObject({ ok: false });
    expect(await giacenza()).toBe(2);
  });

  it("solo magazzino e CEO registrano l'arrivo", async () => {
    const id = await portaA("Ordinata");
    for (const chi of ["amm", "comm", "tec"] as const) {
      come(chi);
      expect(await segnaArrivato(modulo({ id, qty: 5 })), chi).toMatchObject({ ok: false });
    }
    expect(await giacenza()).toBe(2);
  });

  it("una persona disattivata non riceve avvisi", async () => {
    await db.update(staff).set({ attivo: false }).where(eq(staff.id, persone.comm.id));
    const id = await portaA("Ordinata");
    come("mag");
    await segnaArrivato(modulo({ id, qty: 5 }));
    expect(await avvisiDi("comm")).toHaveLength(0);
  });
});
