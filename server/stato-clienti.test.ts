import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { clienti, notifiche, ordini, preventivi, richiesteCliente, storico, trattative } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { type DbProva, aggiungiPersona, creaDbProva } from "@/test/db-prova";

// #64: disattivazione dei clienti (RF17). Le azioni girano davvero su un Postgres in memoria.
const ambiente = vi.hoisted(() => ({ db: null as unknown, io: null as unknown }));
vi.mock("@/db", () => ({ apriDb: () => ambiente.db, db: () => ambiente.db }));
vi.mock("@/lib/sessione", () => ({ trovaPersona: async () => ambiente.io }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));

const { chiediDisattivazione, chiediRiattivazione, creaPreventivo, creaTrattativa, decidiRichiestaCliente, disattivaCliente, riattivaCliente, salvaAnagrafica, salvaDatiFiscali } = await import("./commerciale");

let db: DbProva;
let persone: Record<"comm" | "amm" | "ceo", Persona>;
let cliente: typeof clienti.$inferSelect;

const modulo = (campi: Record<string, string | number>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(campi)) fd.set(k, String(v));
  return fd;
};
const come = (chi: keyof typeof persone) => {
  ambiente.io = persone[chi];
};
const rileggi = async () => (await db.select().from(clienti).where(eq(clienti.id, cliente.id)))[0];
const richieste = () => db.select().from(richiesteCliente);

beforeEach(async () => {
  db = await creaDbProva();
  ambiente.db = db;
  persone = {
    comm: await aggiungiPersona(db, "M. Bianchi", "comm"),
    amm: await aggiungiPersona(db, "A. Conti", "amm"),
    ceo: await aggiungiPersona(db, "N. Bartoli", "ceo"),
  };
  [cliente] = await db
    .insert(clienti)
    .values({ codice: "CL-00001", tipo: "Azienda", nome: "Prova Srl", email: "p@esempio.it", telefono: "055 1", indirizzo: "Via Roma 1", piva: "01234567897", sdi: "M5UXCR1", canale: "Telefono", responsabileId: persone.comm.id })
    .returning();
}, 60_000);

describe("disattivazione del cliente da parte del CEO (#64)", () => {
  it("il CEO disattiva un cliente senza pratiche aperte; motivo e autore restano nello storico", async () => {
    come("ceo");
    expect(await disattivaCliente(modulo({ id: cliente.id, motivo: "Attività cessata" }))).toMatchObject({ ok: true, messaggio: "Cliente CL-00001 disattivato" });
    const c = await rileggi();
    expect(c.disattivatoIl).not.toBeNull();
    expect(c).toMatchObject({ disattivatoDaId: persone.ceo.id, motivoDisattivazione: "Attività cessata" });
    expect((await db.select().from(storico))[0].testo).toBe("Cliente disattivato da N. Bartoli. Motivo: Attività cessata");
  });

  it("il motivo è obbligatorio", async () => {
    come("ceo");
    expect(await disattivaCliente(modulo({ id: cliente.id, motivo: " " }))).toMatchObject({ ok: false, messaggio: "Motivo: campo obbligatorio" });
    expect((await rileggi()).disattivatoIl).toBeNull();
  });

  it("commerciale e Amministrazione non possono disattivare da soli", async () => {
    for (const chi of ["comm", "amm"] as const) {
      come(chi);
      expect(await disattivaCliente(modulo({ id: cliente.id, motivo: "Prova" }))).toMatchObject({ ok: false, messaggio: "Il tuo ruolo non può eseguire questa operazione." });
    }
    expect((await rileggi()).disattivatoIl).toBeNull();
  });

  it("con una trattativa, un ordine o un preventivo aperti la disattivazione si ferma e li elenca", async () => {
    await db.insert(trattative).values({ clienteId: cliente.id, titolo: "Workstation", responsabileId: persone.comm.id });
    await db.insert(ordini).values({ codice: "OC-1", clienteId: cliente.id, titolo: "PC ufficio" });
    await db.insert(preventivi).values({ codice: "PV-2026-001", clienteId: cliente.id, responsabileId: persone.comm.id, titolo: "Monitor", stato: "Inviato" });
    come("ceo");
    const r = await disattivaCliente(modulo({ id: cliente.id, motivo: "Prova" }));
    expect(r).toMatchObject({
      ok: false,
      messaggio:
        "Prova Srl ha ancora pratiche aperte: trattativa «Workstation», ordine OC-1 (Da preparare), preventivo PV-2026-001 (Inviato). Chiudile prima di disattivare il cliente.",
      link: { href: "/trattative" },
    });
    expect((await rileggi()).disattivatoIl).toBeNull();
  });

  it("trattative concluse, ordini spediti e preventivi in bozza o accettati non bloccano", async () => {
    await db.insert(trattative).values({ clienteId: cliente.id, titolo: "Vecchia", fase: "persa", responsabileId: persone.comm.id });
    await db.insert(ordini).values({ codice: "OC-1", clienteId: cliente.id, titolo: "PC", stato: "Pronto / Spedito" });
    await db.insert(preventivi).values([
      { codice: "PV-2026-001", clienteId: cliente.id, responsabileId: persone.comm.id, titolo: "A", stato: "Bozza" },
      { codice: "PV-2026-002", clienteId: cliente.id, responsabileId: persone.comm.id, titolo: "B", stato: "Accettato" },
    ]);
    come("ceo");
    expect(await disattivaCliente(modulo({ id: cliente.id, motivo: "Chiuso" }))).toMatchObject({ ok: true });
  });

  it("un cliente disattivato non riceve nuove trattative né preventivi", async () => {
    come("ceo");
    await disattivaCliente(modulo({ id: cliente.id, motivo: "Chiuso" }));
    come("comm");
    const messaggio = "Il cliente Prova Srl (CL-00001) è disattivato: non si possono aprire nuove trattative o preventivi.";
    expect(await creaTrattativa(modulo({ clienteId: cliente.id, titolo: "Nuova", valore: 100, entro: "" }))).toMatchObject({ ok: false, messaggio });
    expect(await creaPreventivo(modulo({ clienteId: cliente.id, modello: "vuoto", titolo: "Nuovo" }))).toMatchObject({ ok: false, messaggio });
  });

  it("solo il CEO riattiva, con un motivo", async () => {
    come("ceo");
    await disattivaCliente(modulo({ id: cliente.id, motivo: "Chiuso" }));
    come("amm");
    expect((await riattivaCliente(modulo({ id: cliente.id, motivo: "Riaperto" }))).ok).toBe(false);
    come("ceo");
    expect(await riattivaCliente(modulo({ id: cliente.id, motivo: "Riaperto" }))).toMatchObject({ ok: true, messaggio: "Cliente CL-00001 riattivato" });
    expect(await rileggi()).toMatchObject({ disattivatoIl: null, disattivatoDaId: null, motivoDisattivazione: "" });
  });

  it("l'Amministrazione può modificare anagrafica e dati fiscali", async () => {
    come("amm");
    expect(await salvaAnagrafica(modulo({ id: cliente.id, nome: cliente.nome, email: cliente.email, telefono: "055 2", indirizzo: cliente.indirizzo, aggiornatoIl: cliente.aggiornatoIl.toISOString() }))).toMatchObject({ ok: true });
    const aggiornato = await rileggi();
    expect(await salvaDatiFiscali(modulo({ id: cliente.id, piva: cliente.piva, sdi: "ABCDEFG", aggiornatoIl: aggiornato.aggiornatoIl.toISOString() }))).toMatchObject({ ok: true });
    expect(await rileggi()).toMatchObject({ telefono: "055 2", sdi: "ABCDEFG" });
  });
});

describe("richiesta di disattivazione dall'Amministrazione (#64)", () => {
  it("l'Amministrazione chiede, il CEO riceve la notifica e approva: il cliente è disattivato e chi ha chiesto lo sa", async () => {
    come("amm");
    expect(await chiediDisattivazione(modulo({ id: cliente.id, motivo: "Doppione di un altro cliente" }))).toMatchObject({ ok: true, messaggio: "Richiesta di disattivazione di CL-00001 inviata al CEO" });
    expect((await rileggi()).disattivatoIl).toBeNull();
    const [notificaCeo] = await db.select().from(notifiche).where(eq(notifiche.staffId, persone.ceo.id));
    expect(notificaCeo).toMatchObject({ testo: "Richiesta di disattivazione del cliente Prova Srl (CL-00001) da A. Conti", href: "/approvazioni" });

    const [r] = await richieste();
    come("ceo");
    expect(await decidiRichiestaCliente(modulo({ id: r.id, esito: "Approvata" }))).toMatchObject({ ok: true });
    expect(await rileggi()).toMatchObject({ motivoDisattivazione: "Doppione di un altro cliente", disattivatoDaId: persone.ceo.id });
    expect((await richieste())[0]).toMatchObject({ stato: "Approvata", decisoDaId: persone.ceo.id });
    const [notificaAmm] = await db.select().from(notifiche).where(eq(notifiche.staffId, persone.amm.id));
    expect(notificaAmm.testo).toBe("Disattivazione di Prova Srl (CL-00001) approvata dal CEO");
  });

  it("per rifiutare il CEO deve scrivere un commento, che arriva all'Amministrazione", async () => {
    come("amm");
    await chiediDisattivazione(modulo({ id: cliente.id, motivo: "Non compra da anni" }));
    const [r] = await richieste();
    come("ceo");
    expect(await decidiRichiestaCliente(modulo({ id: r.id, esito: "Rifiutata", commento: "" }))).toMatchObject({ ok: false, messaggio: "Per rifiutare scrivi un commento per chi ha chiesto la disattivazione." });
    expect(await decidiRichiestaCliente(modulo({ id: r.id, esito: "Rifiutata", commento: "Ha chiesto un preventivo la settimana scorsa" }))).toMatchObject({ ok: true });
    expect((await rileggi()).disattivatoIl).toBeNull();
    const [notificaAmm] = await db.select().from(notifiche).where(eq(notifiche.staffId, persone.amm.id));
    expect(notificaAmm.testo).toBe("Disattivazione di Prova Srl (CL-00001) rifiutata dal CEO: Ha chiesto un preventivo la settimana scorsa");
  });

  it("niente seconda richiesta finché la prima è in attesa", async () => {
    come("amm");
    await chiediDisattivazione(modulo({ id: cliente.id, motivo: "Uno" }));
    expect(await chiediDisattivazione(modulo({ id: cliente.id, motivo: "Due" }))).toMatchObject({ ok: false, messaggio: "Per Prova Srl c'è già una richiesta di disattivazione in attesa del CEO." });
    expect(await richieste()).toHaveLength(1);
  });

  it("anche la richiesta è bloccata dalle pratiche aperte, e il CEO le ricontrolla al momento di approvare", async () => {
    await db.insert(ordini).values({ codice: "OC-1", clienteId: cliente.id, titolo: "PC" });
    come("amm");
    expect((await chiediDisattivazione(modulo({ id: cliente.id, motivo: "Chiuso" }))).ok).toBe(false);
    expect(await richieste()).toHaveLength(0);

    await db.update(ordini).set({ stato: "Pronto / Spedito" });
    await chiediDisattivazione(modulo({ id: cliente.id, motivo: "Chiuso" }));
    // nel frattempo arriva una nuova trattativa
    await db.insert(trattative).values({ clienteId: cliente.id, titolo: "Nuovo PC", responsabileId: persone.comm.id });
    const [r] = await richieste();
    come("ceo");
    expect((await decidiRichiestaCliente(modulo({ id: r.id, esito: "Approvata" }))).ok).toBe(false);
    expect((await rileggi()).disattivatoIl).toBeNull();
    expect((await richieste())[0].stato).toBe("In attesa CEO");
  });

  it("se il CEO disattiva direttamente, la richiesta in attesa si chiude", async () => {
    come("amm");
    await chiediDisattivazione(modulo({ id: cliente.id, motivo: "Chiuso" }));
    come("ceo");
    await disattivaCliente(modulo({ id: cliente.id, motivo: "Chiuso" }));
    expect((await richieste())[0]).toMatchObject({ stato: "Approvata", commento: "Disattivato direttamente dal CEO" });
  });

  it("il commerciale non può chiedere la disattivazione", async () => {
    come("comm");
    expect((await chiediDisattivazione(modulo({ id: cliente.id, motivo: "Chiuso" }))).ok).toBe(false);
  });
});

describe("richiesta di riattivazione da un commerciale (#64)", () => {
  async function disattivato() {
    come("ceo");
    await disattivaCliente(modulo({ id: cliente.id, motivo: "Attività ferma" }));
  }

  it("il commerciale chiede, il CEO approva: il cliente torna attivo e il commerciale lo sa", async () => {
    await disattivato();
    come("comm");
    expect(await chiediRiattivazione(modulo({ id: cliente.id, motivo: "Ha riaperto e chiede un preventivo" }))).toMatchObject({ ok: true, messaggio: "Richiesta di riattivazione di CL-00001 inviata al CEO" });
    expect((await rileggi()).disattivatoIl).not.toBeNull();
    const [r] = await richieste();
    expect(r).toMatchObject({ tipo: "Riattivazione", stato: "In attesa CEO", richiedenteId: persone.comm.id });

    come("ceo");
    expect(await decidiRichiestaCliente(modulo({ id: r.id, esito: "Approvata" }))).toMatchObject({ ok: true, messaggio: "Cliente CL-00001 riattivato" });
    expect(await rileggi()).toMatchObject({ disattivatoIl: null, motivoDisattivazione: "" });
    const [notifica] = await db.select().from(notifiche).where(eq(notifiche.staffId, persone.comm.id));
    expect(notifica.testo).toBe("Riattivazione di Prova Srl (CL-00001) approvata dal CEO");
  });

  it("il CEO può rifiutare con un commento: il cliente resta disattivato", async () => {
    await disattivato();
    come("comm");
    await chiediRiattivazione(modulo({ id: cliente.id, motivo: "Riprova" }));
    const [r] = await richieste();
    come("ceo");
    expect(await decidiRichiestaCliente(modulo({ id: r.id, esito: "Rifiutata", commento: "Ha ancora fatture non pagate" }))).toMatchObject({ ok: true });
    expect((await rileggi()).disattivatoIl).not.toBeNull();
  });

  it("solo per clienti disattivati, una richiesta alla volta, e solo dai commerciali", async () => {
    come("comm");
    expect(await chiediRiattivazione(modulo({ id: cliente.id, motivo: "x" }))).toMatchObject({ ok: false, messaggio: "Prova Srl è già attivo." });
    await disattivato();
    come("amm");
    expect((await chiediRiattivazione(modulo({ id: cliente.id, motivo: "x" }))).ok).toBe(false);
    come("comm");
    await chiediRiattivazione(modulo({ id: cliente.id, motivo: "Uno" }));
    expect(await chiediRiattivazione(modulo({ id: cliente.id, motivo: "Due" }))).toMatchObject({ ok: false, messaggio: "Per Prova Srl c'è già una richiesta di riattivazione in attesa del CEO." });
  });

  it("se il CEO riattiva direttamente, la richiesta in attesa si chiude", async () => {
    await disattivato();
    come("comm");
    await chiediRiattivazione(modulo({ id: cliente.id, motivo: "Riprova" }));
    come("ceo");
    await riattivaCliente(modulo({ id: cliente.id, motivo: "Riaperto" }));
    expect((await richieste()).find((r) => r.tipo === "Riattivazione")).toMatchObject({ stato: "Approvata", commento: "Riattivato direttamente dal CEO" });
  });
});
