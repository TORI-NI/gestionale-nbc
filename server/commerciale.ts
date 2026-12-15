"use server";
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { articoli, clienti, ordineRighe, ordini, preventivi, preventivoRighe, trattative } from "@/db/schema";
import { FASI, SOGLIA_SCONTO, type StatoPreventivo, TIPI_CLIENTE, totali, transizioneTrattativaConsentita } from "@/lib/dominio";
import { cfValido, normalizzaCf, normalizzaPiva, pivaValida } from "@/lib/fiscale";
import { datiMancanti, elencoMancanti } from "@/lib/cliente";
import { aggiungiGiorni, oggi } from "@/lib/formato";
import { GIORNI_SCADENZA, PRIORITA_ALERT } from "@/lib/scadenze";
import { puoModificareTrattativa } from "@/lib/permessi-trattative";
import { duplicaPreventivo as duplica } from "./duplica";
import { PREFISSO_MODELLO, eliminaModello as elimina, salvaComeModello, vociDaModello } from "./modelli";
import type { Persona } from "@/lib/sessione";
import { Avviso, annota, avvisa, cifre, data, email, esegui, facoltativo, idRiga, importo, intero, prossimo, testo } from "./esegui";

const VENDITE = ["ceo", "comm"] as const;

/* ---------- Clienti ---------- */

const anagrafica = {
  nome: testo("Ragione sociale / Nome"),
  telefono: facoltativo(40),
  email,
  piva: facoltativo(20)
    .transform(normalizzaPiva)
    .refine((v) => !v || pivaValida(v), "Partita IVA non valida: servono 11 cifre, controlla di averle scritte giuste."),
  codiceFiscale: facoltativo(20)
    .transform(normalizzaCf)
    .refine((v) => !v || cfValido(v), "Codice fiscale non valido: controlla le lettere e le cifre (16 caratteri, oppure 11 cifre per un'azienda)."),
  sdi: facoltativo(80),
  indirizzo: facoltativo(300),
};

/**
 * Omonimi ammessi, doppioni no: blocca se un altro cliente ha la stessa partita IVA o lo stesso
 * codice fiscale. Il blocco fa passare un salvataggio alla volta; l'indice unico resta l'ultima difesa.
 */
async function bloccaDoppioni(tx: Tx, { piva, codiceFiscale }: { piva: string; codiceFiscale: string }, escludi?: number) {
  const valori = [piva, codiceFiscale].filter(Boolean);
  if (!valori.length) return;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('clienti:dati-fiscali'))`);
  const [doppio] = await tx
    .select()
    .from(clienti)
    .where(and(or(inArray(clienti.piva, valori), inArray(clienti.codiceFiscale, valori)), escludi ? ne(clienti.id, escludi) : undefined))
    .limit(1);
  if (!doppio) return;
  const dato = doppio.piva && valori.includes(doppio.piva) ? `la partita IVA ${doppio.piva}` : `il codice fiscale ${doppio.codiceFiscale}`;
  throw new Avviso(`Esiste già il cliente ${doppio.nome} (${doppio.codice}) con ${dato}. Il cliente non è stato salvato.`, [], {
    href: `/clienti/${doppio.codice}`,
    testo: `Apri ${doppio.codice}`,
  });
}

/** #39: niente anagrafiche con solo nome ed email. */
function richiediCompleto(a: Parameters<typeof datiMancanti>[0]) {
  const mancanti = datiMancanti(a);
  if (mancanti.length) throw new Avviso(`Anagrafica incompleta: ${elencoMancanti(mancanti)}.`);
}

/** #40: un preventivo si emette solo per un cliente con l'anagrafica completa. */
async function richiediClientePerEmissione(tx: Tx, clienteId: number) {
  const [c] = await tx.select().from(clienti).where(eq(clienti.id, clienteId));
  const mancanti = datiMancanti(c);
  if (!mancanti.length) return;
  throw new Avviso(`Prima di emettere il preventivo completa l'anagrafica di ${c.nome}: ${elencoMancanti(mancanti)}.`, [], {
    href: `/clienti/${c.codice}`,
    testo: `Completa ${c.codice}`,
  });
}

export async function creaCliente(dati: FormData) {
  return esegui(VENDITE, z.object({ ...anagrafica, tipo: z.enum(TIPI_CLIENTE) }), dati, async ({ tx, dati }) => {
    richiediCompleto(dati);
    await bloccaDoppioni(tx, dati);
    const codice = "CL-" + cifre(await prossimo(tx, "CL"), 5);
    await tx.insert(clienti).values({ ...dati, codice });
    return { messaggio: "Cliente aggiunto", vai: `/clienti/${codice}` };
  });
}

export async function salvaCliente(dati: FormData) {
  return esegui(VENDITE, z.object({ ...anagrafica, id: idRiga }), dati, async ({ tx, dati: { id, ...campi } }) => {
    const [attuale] = await tx.select({ tipo: clienti.tipo }).from(clienti).where(eq(clienti.id, id));
    if (!attuale) throw new Avviso("Cliente non trovato.");
    richiediCompleto({ ...campi, tipo: attuale.tipo });
    await bloccaDoppioni(tx, campi, id);
    await tx.update(clienti).set(campi).where(eq(clienti.id, id));
    return "Anagrafica salvata";
  });
}

export async function aggiungiNota(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga, nota: testo("Nota", 1000) }), dati, async ({ tx, io, dati }) => {
    await annota(tx, io, { clienteId: dati.id }, dati.nota);
    return "Nota salvata";
  });
}

/* ---------- Trattative ---------- */

const fase = z.enum(FASI.map((f) => f.id));

export async function creaTrattativa(dati: FormData) {
  const schema = z.object({
    clienteId: idRiga,
    titolo: testo("Oggetto"),
    valore: importo("Valore stimato"),
    prossimaAzione: facoltativo(),
    entro: data("Scadenza").or(z.literal("").transform(() => null)),
  });
  return esegui(VENDITE, schema, dati, async ({ tx, io, dati }) => {
    await tx.insert(trattative).values({ ...dati, responsabileId: io.id });
    return "Trattativa creata";
  });
}

export async function spostaTrattativa(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga, fase }), dati, async ({ tx, io, dati }) => {
    const [attuale] = await tx.select().from(trattative).where(eq(trattative.id, dati.id)).for("update");
    if (!attuale || !puoModificareTrattativa(io.ruolo, io.id, attuale.responsabileId)) {
      throw new Avviso("Trattativa non disponibile o modifica non autorizzata.");
    }
    if (!transizioneTrattativaConsentita(attuale.fase, dati.fase)) throw new Avviso("Una trattativa conclusa non può essere spostata.");
    if (attuale.fase !== dati.fase) {
      await tx.update(trattative).set({ fase: dati.fase }).where(eq(trattative.id, dati.id));
    }
    return "Trattativa spostata";
  });
}

/* ---------- Preventivi ---------- */

const MODELLI = {
  custom: ["CPU-I7-14", "RAM-32-D5", "SSD-NV-2T", "GPU-4070S", "PSU-850G", "CASE-PRO", "LIC-W11P", "SRV-BUILD"].map((c) => [c, 1] as const),
  peri: [["MON-27Q", 2], ["KEY-MECH", 2]] as const,
  vuoto: [] as const,
};

const MODIFICABILI: StatoPreventivo[] = ["Bozza", "Rifiutato"];

async function preventivo(tx: Tx, id: number, stati: StatoPreventivo[]) {
  // for update: due persone non possono cambiare stato allo stesso preventivo insieme
  const [p] = await tx.select().from(preventivi).where(eq(preventivi.id, id)).for("update");
  if (!p) throw new Avviso("Preventivo non trovato.");
  if (!stati.includes(p.stato)) throw new Avviso(`Il preventivo ${p.codice} ora è «${p.stato}»: ricarica la pagina.`);
  return p;
}

const cambiaStato = async (tx: Tx, io: Persona, id: number, campi: Partial<typeof preventivi.$inferInsert>, nota: string) => {
  await tx.update(preventivi).set(campi).where(eq(preventivi.id, id));
  await annota(tx, io, { preventivoId: id }, nota);
};

export async function creaPreventivo(dati: FormData) {
  const schema = z.object({
    clienteId: idRiga,
    // modelli fissi (custom, peri, vuoto) oppure un modello salvato: «m-<id>» (#70)
    modello: z.string().regex(/^(custom|peri|vuoto|m-\d+)$/, "Modello non valido"),
    titolo: testo("Titolo proposta"),
  });
  return esegui(VENDITE, schema, dati, async ({ tx, io, dati }) => {
    const anno = oggi().slice(0, 4);
    const codice = `PV-${anno}-${cifre(await prossimo(tx, `PV-${anno}`), 3)}`;
    const [p] = await tx.insert(preventivi).values({ codice, clienteId: dati.clienteId, responsabileId: io.id, titolo: dati.titolo, scadenza: aggiungiGiorni(oggi(), GIORNI_SCADENZA) }).returning();
    let nota = "Preventivo creato";
    let avvisoSaltati = "";
    if (dati.modello.startsWith(PREFISSO_MODELLO)) {
      const { modello, voci, saltati } = await vociDaModello(tx, Number(dati.modello.slice(PREFISSO_MODELLO.length)));
      if (voci.length) await tx.insert(preventivoRighe).values(voci.map((v) => ({ ...v, preventivoId: p.id })));
      nota = `Preventivo creato dal modello «${modello.nome}»${saltati.length ? ` · non copiati perché disattivati: ${saltati.join(", ")}` : ""}`;
      if (saltati.length) avvisoSaltati = ` (${saltati.length} ${saltati.length === 1 ? "articolo disattivato non copiato" : "articoli disattivati non copiati"})`;
    } else {
      const voci = MODELLI[dati.modello as keyof typeof MODELLI];
      if (voci.length) {
        const trovati = await tx.select().from(articoli).where(and(inArray(articoli.codice, voci.map(([c]) => c)), eq(articoli.attivo, true)));
        const righe = voci.flatMap(([c, qty]) => {
          const a = trovati.find((x) => x.codice === c);
          return a ? [{ preventivoId: p.id, articoloCodice: c, descrizione: a.nome, prezzo: a.prezzo, costo: a.costo, qty }] : [];
        });
        if (righe.length) await tx.insert(preventivoRighe).values(righe);
      }
    }
    await annota(tx, io, { preventivoId: p.id }, nota);
    return { messaggio: `Preventivo ${codice} creato${avvisoSaltati}`, vai: `/preventivi/${codice}` };
  });
}

export async function aggiungiVoce(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga, codice: testo("Articolo", 60) }), dati, async ({ tx, dati }) => {
    await preventivo(tx, dati.id, MODIFICABILI);
    const [a] = await tx.select().from(articoli).where(eq(articoli.codice, dati.codice));
    if (!a) throw new Avviso("Articolo non trovato.");
    if (!a.attivo) throw new Avviso("Articolo disattivato: non si può aggiungere ai preventivi.");
    const [esistente] = await tx
      .select()
      .from(preventivoRighe)
      .where(and(eq(preventivoRighe.preventivoId, dati.id), eq(preventivoRighe.articoloCodice, a.codice)));
    if (esistente) await tx.update(preventivoRighe).set({ qty: esistente.qty + 1 }).where(eq(preventivoRighe.id, esistente.id));
    else await tx.insert(preventivoRighe).values({ preventivoId: dati.id, articoloCodice: a.codice, descrizione: a.nome, prezzo: a.prezzo, costo: a.costo, qty: 1 });
    return "Voce aggiunta";
  });
}

export async function salvaVoce(dati: FormData) {
  // i due campi si salvano separatamente: si aggiorna solo quello ricevuto
  const schema = z.object({
    id: idRiga,
    rigaId: idRiga,
    qty: intero("Quantità", 1, 9999).optional(),
    sconto: z.coerce.number({ error: "Sconto: numero non valido" }).min(0, "Sconto: minimo 0%").max(50, "Sconto: massimo 50%").optional(),
  });
  return esegui(VENDITE, schema, dati, async ({ tx, dati }) => {
    await preventivo(tx, dati.id, MODIFICABILI);
    if (dati.qty === undefined && dati.sconto === undefined) throw new Avviso("Nessuna modifica da salvare.");
    await tx
      .update(preventivoRighe)
      .set({ qty: dati.qty, sconto: dati.sconto })
      .where(and(eq(preventivoRighe.id, dati.rigaId), eq(preventivoRighe.preventivoId, dati.id)));
    return "Voce aggiornata";
  });
}

export async function rimuoviVoce(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga, rigaId: idRiga }), dati, async ({ tx, dati }) => {
    await preventivo(tx, dati.id, MODIFICABILI);
    await tx.delete(preventivoRighe).where(and(eq(preventivoRighe.id, dati.rigaId), eq(preventivoRighe.preventivoId, dati.id)));
    return "Voce rimossa";
  });
}

export async function confermaPreventivo(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const p = await preventivo(tx, dati.id, MODIFICABILI);
    const righe = await tx.select().from(preventivoRighe).where(eq(preventivoRighe.preventivoId, p.id));
    if (!righe.length) throw new Avviso("Aggiungi almeno una voce.");
    await richiediClientePerEmissione(tx, p.clienteId);
    const versione = p.stato === "Rifiutato" ? p.versione + 1 : p.versione;
    const { scontoMassimo } = totali(righe);

    // Il CEO è il validatore finale: i suoi sconti non hanno bisogno di un'altra approvazione.
    if (scontoMassimo > SOGLIA_SCONTO && io.ruolo !== "ceo") {
      const motivoCeo = `Sconto applicato fino al ${scontoMassimo}% (supera soglia standard ${SOGLIA_SCONTO}%).`;
      await cambiaStato(tx, io, p.id, { stato: "In approvazione CEO", motivoCeo, versione }, "Inviato al CEO per autorizzazione sconto");
      await avvisa(tx, io, { ruoli: ["ceo"] }, `Preventivo ${p.codice} attende autorizzazione CEO`, "/approvazioni");
      return "Sconto oltre soglia: inviato al CEO";
    }
    await cambiaStato(tx, io, p.id, { stato: "Approvato", versione }, "Preventivo confermato e pronto per invio email");
    return "Preventivo pronto da inviare";
  });
}

export async function decidiPreventivo(dati: FormData) {
  return esegui(["ceo"], z.object({ id: idRiga, esito: z.enum(["Approvato", "Rifiutato"]) }), dati, async ({ tx, io, dati }) => {
    const p = await preventivo(tx, dati.id, ["In approvazione CEO"]);
    const si = dati.esito === "Approvato";
    await cambiaStato(tx, io, p.id, { stato: dati.esito }, si ? `Approvato dal CEO ${io.nome}` : "Rifiutato dal CEO: margine o sconto non autorizzato");
    await avvisa(tx, io, { persone: [p.responsabileId] }, si ? `Preventivo ${p.codice} approvato dal CEO: pronto per l'invio` : `Preventivo ${p.codice} respinto dal CEO`, `/preventivi/${p.codice}`);
    return `Preventivo ${p.codice} ${si ? "approvato" : "respinto"}`;
  });
}

// Registra l'invio fatto a mano: l'app non spedisce email ai clienti.
export async function segnaInviato(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const p = await preventivo(tx, dati.id, ["Approvato"]);
    await richiediClientePerEmissione(tx, p.clienteId);
    const [c] = await tx.select().from(clienti).where(eq(clienti.id, p.clienteId));
    await cambiaStato(tx, io, p.id, { stato: "Inviato" }, `PDF inviato via email a ${c.email}`);
    await annota(tx, io, { clienteId: c.id }, `Inviato preventivo ${p.codice} via email`);
    return "Segnato come inviato";
  });
}

export async function accettaPreventivo(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const p = await preventivo(tx, dati.id, ["Inviato"]);
    const righe = await tx.select().from(preventivoRighe).where(eq(preventivoRighe.preventivoId, p.id)).orderBy(preventivoRighe.id);
    const codice = `OC-${await prossimo(tx, "OC")}`;
    const [o] = await tx.insert(ordini).values({ codice, preventivoId: p.id, clienteId: p.clienteId, titolo: p.titolo }).returning();
    await tx.insert(ordineRighe).values(righe.map((r) => ({ ordineId: o.id, articoloCodice: r.articoloCodice, descrizione: r.descrizione, qty: r.qty })));
    await annota(tx, io, { ordineId: o.id }, `Ordine creato da preventivo accettato ${p.codice}`);
    await cambiaStato(tx, io, p.id, { stato: "Accettato" }, `Cliente ha accettato · Generato ordine ${codice}`);
    await avvisa(tx, io, { ruoli: ["mag"] }, `Nuovo ordine ${codice} da preparare e assegnare`, `/ordini/${codice}`);
    return { messaggio: `Ordine ${codice} inviato al Magazziniere`, vai: `/ordini/${codice}` };
  });
}

/** #37: scadenza, preavviso, priorità e note dell'alert di un preventivo. */
export async function salvaScadenza(dati: FormData) {
  const schema = z.object({
    id: idRiga,
    scadenza: data("Scadenza"),
    promemoriaGiorni: intero("Avviso giorni prima", 0, 60),
    priorita: z.enum(PRIORITA_ALERT, "Priorità non valida"),
    notaScadenza: facoltativo(1000),
  });
  return esegui(VENDITE, schema, dati, async ({ tx, dati: { id, ...campi } }) => {
    const [p] = await tx.select().from(preventivi).where(eq(preventivi.id, id)).for("update");
    if (!p) throw new Avviso("Preventivo non trovato.");
    // nuova data o nuovo preavviso: l'alert ricomincia e avviserà di nuovo al momento giusto
    const ripartire = p.scadenza !== campi.scadenza || p.promemoriaGiorni !== campi.promemoriaGiorni;
    await tx.update(preventivi).set({ ...campi, ...(ripartire ? { avvisoScadenza: "" } : {}) }).where(eq(preventivi.id, id));
    return `Scadenza di ${p.codice} aggiornata`;
  });
}

/* ---------- Duplicazione (#38) ---------- */

// Copia un preventivo in una nuova bozza, anche per un altro cliente: l'originale resta com'è.
export async function duplicaPreventivo(dati: FormData) {
  const schema = z.object({
    id: idRiga,
    clienteId: idRiga,
    titolo: testo("Titolo proposta"),
    // casella: presente solo se spuntata
    aggiornaPrezzi: z.literal("1").optional(),
  });
  return esegui(VENDITE, schema, dati, async ({ tx, io, dati }) => {
    const { codice, prezziCambiati, vociSaltate } = await duplica(tx, io, { ...dati, aggiornaPrezzi: dati.aggiornaPrezzi === "1" });
    const note = [
      prezziCambiati ? `${prezziCambiati} ${prezziCambiati === 1 ? "prezzo aggiornato" : "prezzi aggiornati"}` : "",
      vociSaltate ? `${vociSaltate} ${vociSaltate === 1 ? "voce non copiata perché disattivata" : "voci non copiate perché disattivate"}` : "",
    ].filter(Boolean);
    return { messaggio: `Bozza ${codice} creata${note.length ? ` (${note.join(", ")})` : ""}`, vai: `/preventivi/${codice}` };
  });
}

/* ---------- Modelli salvati (#70) ---------- */

export async function salvaModello(dati: FormData) {
  const schema = z.object({ id: idRiga, nome: testo("Nome del modello", 80), descrizione: facoltativo(300) });
  return esegui(VENDITE, schema, dati, async ({ tx, io, dati }) => {
    const m = await salvaComeModello(tx, io, { preventivoId: dati.id, nome: dati.nome, descrizione: dati.descrizione });
    return `Modello «${m.nome}» salvato con ${m.voci} ${m.voci === 1 ? "voce" : "voci"}`;
  });
}

export async function eliminaModello(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const nome = await elimina(tx, io, dati.id);
    return `Modello «${nome}» eliminato`;
  });
}
