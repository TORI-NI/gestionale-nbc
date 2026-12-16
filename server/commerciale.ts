"use server";
import { and, eq, inArray, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { articoli, clienti, modificheFiscali, ordineRighe, ordini, preventivi, preventivoRighe, richiesteCliente, richiesteProroga, staff, trattative } from "@/db/schema";
import { CANALE_NON_INDICATO, CANALI_CLIENTE, FASI, SOGLIA_SCONTO, type StatoPreventivo, TIPI_CLIENTE, type TipoRichiestaCliente, TUTTI_CANALI_CLIENTE, bloccoFase, faseDopoPreventivo, totali, trattativaConclusa } from "@/lib/dominio";
import { cfValido, normalizzaCf, normalizzaPiva, pivaValida } from "@/lib/fiscale";
import { datiMancanti, elencoMancanti } from "@/lib/cliente";
import { aggiungiGiorni, giorno, isoData, oggi } from "@/lib/formato";
import { GIORNI_SCADENZA, PRIORITA_ALERT } from "@/lib/scadenze";
import { puoModificareTrattativa } from "@/lib/permessi-trattative";
import { duplicaPreventivo as duplica } from "./duplica";
import { PREFISSO_MODELLO, eliminaModello as elimina, salvaComeModello, vociDaModello } from "./modelli";
import { richiediSenzaPratiche } from "./pratiche";
import {
  type CampoFiscale,
  DATI_FISCALI,
  SOLO_CONSULTAZIONE,
  puoModificareAnagrafica,
  puoModificareDatiFiscali,
  puoModificarePreventivo,
  regolaScadenza,
  scaduto,
  serveApprovazioneFiscale,
} from "@/lib/permessi-commerciali";
import type { Persona } from "@/lib/sessione";
import { Avviso, annota, avvisa, cifre, data, email, esegui, facoltativo, idRiga, importo, intero, prossimo, salvaSeNonCambiato, testo, versioneLetta } from "./esegui";

const VENDITE = ["ceo", "comm"] as const;
/** #64: l'Amministrazione apre i clienti per completare i dati fiscali. */
const CLIENTI = ["ceo", "comm", "amm"] as const;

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

/** #64: un cliente disattivato, o archiviato, non riceve nuove trattative o preventivi. */
async function richiediClienteAttivo(tx: Tx, clienteId: number) {
  const [c] = await tx.select().from(clienti).where(eq(clienti.id, clienteId));
  if (!c) throw new Avviso("Cliente non trovato.");
  if (c.disattivatoIl) throw new Avviso(`Il cliente ${c.nome} (${c.codice}) è disattivato: non si possono aprire nuove trattative o preventivi.`);
  if (c.archiviatoIl) throw new Avviso(`Il cliente ${c.nome} (${c.codice}) è archiviato: ripristinalo per aprire nuove trattative o preventivi.`);
  return c;
}

/** #40: un preventivo si emette solo per un cliente con l'anagrafica completa (e attivo, #64). */
async function richiediClientePerEmissione(tx: Tx, clienteId: number) {
  const c = await richiediClienteAttivo(tx, clienteId);
  const mancanti = datiMancanti(c);
  if (!mancanti.length) return;
  throw new Avviso(`Prima di emettere il preventivo completa l'anagrafica di ${c.nome}: ${elencoMancanti(mancanti)}.`, [], {
    href: `/clienti/${c.codice}`,
    testo: `Completa ${c.codice}`,
  });
}

/**
 * #64: registrazione veloce. Bastano nome, telefono, email e canale; i dati fiscali si completano dopo
 * e intanto il cliente resta «Da completare» (non si possono confermare né inviare preventivi, #40).
 */
export async function creaCliente(dati: FormData) {
  const schema = z.object({
    ...anagrafica,
    tipo: z.enum(TIPI_CLIENTE),
    telefono: testo("Telefono", 40),
    canale: z.enum(CANALI_CLIENTE, "Canale: scegli da dove arriva il cliente"),
  });
  return esegui(VENDITE, schema, dati, async ({ tx, io, dati }) => {
    await bloccaDoppioni(tx, dati);
    const codice = "CL-" + cifre(await prossimo(tx, "CL"), 5);
    // #61: chi crea il cliente ne diventa il commerciale di riferimento
    await tx.insert(clienti).values({ ...dati, codice, responsabileId: io.id });
    const mancanti = datiMancanti(dati);
    return { messaggio: mancanti.length ? `Cliente aggiunto, da completare: ${elencoMancanti(mancanti)}` : "Cliente aggiunto", vai: `/clienti/${codice}` };
  });
}

type Cliente = typeof clienti.$inferSelect;

async function clientePerModifica(tx: Tx, id: number) {
  const [c] = await tx.select().from(clienti).where(eq(clienti.id, id)).for("update");
  if (!c) throw new Avviso("Cliente non trovato.");
  return c;
}

/** Messaggio dopo il salvataggio, con i dati obbligatori che mancano ancora (#39, #64). */
function esitoAnagrafica(prima: Cliente, dopo: Cliente) {
  const mancanti = datiMancanti(dopo);
  if (datiMancanti(prima).length && !mancanti.length) return `Anagrafica di ${prima.codice} completa: il cliente è attivo`;
  return mancanti.length ? `Anagrafica di ${prima.codice} salvata, da completare: ${elencoMancanti(mancanti)}` : "Anagrafica salvata";
}

/** «Telefono: «055 1» → «055 2»; Email: …» per lo storico: valore prima e dopo (#61). */
const differenze = <T extends Record<string, unknown>>(prima: T, dopo: Partial<T>, etichette: Partial<Record<keyof T, string>>) =>
  (Object.keys(etichette) as (keyof T)[])
    .filter((k) => dopo[k] !== undefined && dopo[k] !== prima[k])
    .map((k) => `${etichette[k]}: «${prima[k] || "vuoto"}» → «${dopo[k] || "vuoto"}»`)
    .join("; ");

const ETICHETTE_ANAGRAFICA = { nome: "Nome", telefono: "Telefono", email: "Email", indirizzo: "Indirizzo", canale: "Canale" } as const;

/** #61: nome, recapiti, indirizzo e canale. Commerciale di riferimento, Amministrazione e CEO. */
export async function salvaAnagrafica(dati: FormData) {
  const { nome, telefono, email, indirizzo } = anagrafica;
  const schema = z.object({ nome, telefono, email, indirizzo, id: idRiga, ...versioneLetta, canale: z.enum(TUTTI_CANALI_CLIENTE, "Canale non valido").optional() });
  return esegui(CLIENTI, schema, dati, async ({ tx, io, dati: { id, aggiornatoIl, cambiati, ...campi } }) => {
    const attuale = await clientePerModifica(tx, id);
    if (!puoModificareAnagrafica(io.ruolo, io.id, attuale.responsabileId)) throw new Avviso("Cliente di un altro commerciale: puoi consultarlo e aggiungere note, non cambiarne i dati.");
    // «Non indicato» resta solo ai clienti registrati prima del campo canale
    if (campi.canale === CANALE_NON_INDICATO && attuale.canale !== CANALE_NON_INDICATO) throw new Avviso("Canale: scegli da dove arriva il cliente.");
    const scheda = { nome: `Cliente ${attuale.codice} ${attuale.nome}`, href: `/clienti/${attuale.codice}` };
    await salvaSeNonCambiato(tx, io, clienti, eq(clienti.id, id), { aggiornatoIl, cambiati }, campi, scheda);
    const cambi = differenze(attuale, campi, ETICHETTE_ANAGRAFICA);
    if (cambi) await annota(tx, io, { clienteId: id }, `Anagrafica modificata da ${io.nome}. ${cambi}`);
    return esitoAnagrafica(attuale, { ...attuale, ...campi });
  });
}

/**
 * #61: partita IVA, codice fiscale e SDI/PEC. Li modificano Amministrazione e CEO (il commerciale solo
 * quando crea il cliente). Il commerciale di riferimento viene avvisato e lo storico tiene prima e dopo.
 * Partita IVA o codice fiscale di un cliente con ordini restano in attesa del CEO.
 */
export async function salvaDatiFiscali(dati: FormData) {
  const { piva, codiceFiscale, sdi } = anagrafica;
  return esegui(CLIENTI, z.object({ id: idRiga, ...versioneLetta, piva, codiceFiscale, sdi }), dati, async ({ tx, io, dati }) => {
    const { id, aggiornatoIl, cambiati: campiCambiati, ...campi } = dati;
    if (!puoModificareDatiFiscali(io.ruolo)) throw new Avviso("I dati fiscali li modifica l'Amministrazione: chiedile di aggiornarli.");
    const attuale = await clientePerModifica(tx, id);
    const cambiati = (Object.keys(DATI_FISCALI) as CampoFiscale[]).filter((k) => campi[k] !== attuale[k]);
    if (!cambiati.length) return "Dati fiscali invariati";
    await bloccaDoppioni(tx, campi, id);
    const haOrdini = (await tx.select({ id: ordini.id }).from(ordini).where(eq(ordini.clienteId, id)).limit(1)).length > 0;
    const daApprovare = cambiati.filter((k) => serveApprovazioneFiscale(io.ruolo, k, haOrdini));
    const subito = cambiati.filter((k) => !daApprovare.includes(k));
    const scheda = `/clienti/${attuale.codice}`;

    if (subito.length) {
      const nuovi = Object.fromEntries(subito.map((k) => [k, campi[k]]));
      await salvaSeNonCambiato(tx, io, clienti, eq(clienti.id, id), { aggiornatoIl, cambiati: campiCambiati }, nuovi, { nome: `Cliente ${attuale.codice} ${attuale.nome}`, href: scheda });
      await annota(tx, io, { clienteId: id }, `Dati fiscali modificati da ${io.nome}. ${differenze(attuale, nuovi, DATI_FISCALI)}`);
      const quali = subito.map((k) => DATI_FISCALI[k]).join(", ");
      await avvisa(tx, io, { persone: [attuale.responsabileId] }, `${io.nome} ha cambiato ${quali} di ${attuale.nome} (${attuale.codice})`, scheda);
    } else {
      await salvaSeNonCambiato(tx, io, clienti, eq(clienti.id, id), { aggiornatoIl, cambiati: campiCambiati }, {}, { nome: `Cliente ${attuale.codice} ${attuale.nome}`, href: scheda });
    }
    for (const campo of daApprovare) {
      const [aperta] = await tx.select().from(modificheFiscali).where(and(eq(modificheFiscali.clienteId, id), eq(modificheFiscali.campo, campo), eq(modificheFiscali.stato, "In attesa CEO")));
      if (aperta) throw new Avviso(`Per ${attuale.nome} c'è già un cambio di ${DATI_FISCALI[campo]} in attesa del CEO.`);
      await tx.insert(modificheFiscali).values({ clienteId: id, campo, prima: attuale[campo], nuovo: campi[campo], richiedenteId: io.id });
      await annota(tx, io, { clienteId: id }, `Cambio chiesto al CEO da ${io.nome} (il cliente ha già ordini). ${differenze(attuale, { [campo]: campi[campo] }, DATI_FISCALI)}`);
      await avvisa(tx, io, { ruoli: ["ceo"] }, `Cambio di ${DATI_FISCALI[campo]} di ${attuale.nome} (${attuale.codice}) da approvare`, "/approvazioni");
    }
    if (!daApprovare.length) return esitoAnagrafica(attuale, { ...attuale, ...campi });
    const attesa = `${daApprovare.map((k) => DATI_FISCALI[k]).join(" e ")} in attesa del CEO: il cliente ha già ordini`;
    return subito.length ? `Dati fiscali di ${attuale.codice} salvati; ${attesa}` : `${attesa[0].toUpperCase()}${attesa.slice(1)}`;
  });
}

/** Il CEO approva o rifiuta il cambio di partita IVA o codice fiscale (#61). */
export async function decidiModificaFiscale(dati: FormData) {
  const schema = z.object({ id: idRiga, esito: z.enum(["Approvata", "Rifiutata"]), commento: facoltativo(500) });
  return esegui(["ceo"], schema, dati, async ({ tx, io, dati }) => {
    const [m] = await tx.select().from(modificheFiscali).where(eq(modificheFiscali.id, dati.id)).for("update");
    if (!m) throw new Avviso("Richiesta non trovata.");
    if (m.stato !== "In attesa CEO") throw new Avviso(`La richiesta è già «${m.stato}»: ricarica la pagina.`);
    const si = dati.esito === "Approvata";
    if (!si && !dati.commento) throw new Avviso("Per rifiutare scrivi un commento per chi ha chiesto il cambio.");
    const c = await clientePerModifica(tx, m.clienteId);
    const campo = m.campo as CampoFiscale;
    const cambio = differenze(c, { [campo]: m.nuovo }, DATI_FISCALI) || `${DATI_FISCALI[campo]}: «${m.nuovo}»`;
    if (si) {
      await bloccaDoppioni(tx, { piva: "", codiceFiscale: "", [campo]: m.nuovo }, c.id);
      await tx.update(clienti).set({ [campo]: m.nuovo }).where(eq(clienti.id, c.id));
      await annota(tx, io, { clienteId: c.id }, `Cambio approvato dal CEO ${io.nome}. ${cambio}`);
    } else {
      await annota(tx, io, { clienteId: c.id }, `Cambio rifiutato dal CEO ${io.nome}: ${dati.commento}. ${cambio}`);
    }
    await tx.update(modificheFiscali).set({ stato: dati.esito, decisoDaId: io.id, decisoIl: new Date(), commento: dati.commento }).where(eq(modificheFiscali.id, m.id));
    const esito = si ? "approvato dal CEO" : `rifiutato dal CEO: ${dati.commento}`;
    await avvisa(tx, io, { persone: [m.richiedenteId, c.responsabileId] }, `Cambio di ${DATI_FISCALI[campo]} di ${c.nome} (${c.codice}) ${esito}`, `/clienti/${c.codice}`);
    return `Cambio di ${DATI_FISCALI[campo]} di ${c.codice} ${si ? "approvato" : "rifiutato"}`;
  });
}

/** Commerciale (o CEO) attivo a cui assegnare un cliente o un preventivo. */
async function commercialeAttivo(tx: Tx, id: number) {
  const [p] = await tx.select().from(staff).where(and(eq(staff.id, id), eq(staff.attivo, true), inArray(staff.ruolo, ["ceo", "comm"])));
  if (!p) throw new Avviso("Seleziona un commerciale attivo.");
  return p;
}

/** #61: il CEO cambia il commerciale di riferimento del cliente. */
export async function assegnaResponsabileCliente(dati: FormData) {
  return esegui(["ceo"], z.object({ id: idRiga, responsabileId: idRiga }), dati, async ({ tx, io, dati }) => {
    const c = await clientePerModifica(tx, dati.id);
    const nuovo = await commercialeAttivo(tx, dati.responsabileId);
    if (c.responsabileId === nuovo.id) return "Commerciale invariato";
    await tx.update(clienti).set({ responsabileId: nuovo.id }).where(eq(clienti.id, c.id));
    await annota(tx, io, { clienteId: c.id }, `Commerciale di riferimento cambiato dal CEO: ora è ${nuovo.nome}`);
    await avvisa(tx, io, { persone: [nuovo.id] }, `Ora sei il commerciale di riferimento di ${c.nome} (${c.codice})`, `/clienti/${c.codice}`);
    return `Cliente ${c.codice} assegnato a ${nuovo.nome}`;
  });
}

/* ---------- Disattivazione dei clienti (#64, RF17) ---------- */

async function clienteDaDisattivare(tx: Tx, id: number) {
  const [c] = await tx.select().from(clienti).where(eq(clienti.id, id)).for("update");
  if (!c) throw new Avviso("Cliente non trovato.");
  if (c.disattivatoIl) throw new Avviso(`${c.nome} è già disattivato.`);
  await richiediSenzaPratiche(tx, c, "disattivare");
  return c;
}

async function disattiva(tx: Tx, io: Persona, c: typeof clienti.$inferSelect, motivo: string) {
  await tx.update(clienti).set({ disattivatoIl: new Date(), disattivatoDaId: io.id, motivoDisattivazione: motivo }).where(eq(clienti.id, c.id));
  await annota(tx, io, { clienteId: c.id }, `Cliente disattivato da ${io.nome}. Motivo: ${motivo}`);
}

const motivo = testo("Motivo", 500);

/** Richiesta al CEO ancora in attesa per questo cliente, se c'è. */
async function richiestaInAttesa(tx: Tx, clienteId: number) {
  const [r] = await tx
    .select()
    .from(richiesteCliente)
    .where(and(eq(richiesteCliente.clienteId, clienteId), eq(richiesteCliente.stato, "In attesa CEO")));
  return r;
}

/** Il CEO ha agito direttamente: la richiesta in attesa si chiude e chi l'aveva fatta lo sa. */
async function chiudiRichiesta(tx: Tx, io: Persona, c: typeof clienti.$inferSelect, tipo: TipoRichiestaCliente, commento: string) {
  const chiuse = await tx
    .update(richiesteCliente)
    .set({ stato: "Approvata", decisoDaId: io.id, decisoIl: new Date(), commento })
    .where(and(eq(richiesteCliente.clienteId, c.id), eq(richiesteCliente.tipo, tipo), eq(richiesteCliente.stato, "In attesa CEO")))
    .returning();
  const fatto = tipo === "Disattivazione" ? "disattivato" : "riattivato";
  for (const r of chiuse) await avvisa(tx, io, { persone: [r.richiedenteId] }, `Il CEO ha ${fatto} il cliente ${c.nome} (${c.codice})`, `/clienti/${c.codice}`);
}

/** Solo il CEO disattiva in autonomia. Il cliente non si cancella: resta nello storico. */
export async function disattivaCliente(dati: FormData) {
  return esegui(["ceo"], z.object({ id: idRiga, motivo }), dati, async ({ tx, io, dati }) => {
    const c = await clienteDaDisattivare(tx, dati.id);
    await disattiva(tx, io, c, dati.motivo);
    await chiudiRichiesta(tx, io, c, "Disattivazione", "Disattivato direttamente dal CEO");
    return `Cliente ${c.codice} disattivato`;
  });
}

/** L'Amministrazione chiede la disattivazione: decide il CEO in Approvazioni. */
export async function chiediDisattivazione(dati: FormData) {
  return esegui(["amm"], z.object({ id: idRiga, motivo }), dati, async ({ tx, io, dati }) => {
    const c = await clienteDaDisattivare(tx, dati.id);
    if (await richiestaInAttesa(tx, c.id)) throw new Avviso(`Per ${c.nome} c'è già una richiesta di disattivazione in attesa del CEO.`);
    await tx.insert(richiesteCliente).values({ clienteId: c.id, tipo: "Disattivazione", richiedenteId: io.id, motivo: dati.motivo });
    await annota(tx, io, { clienteId: c.id }, `Richiesta di disattivazione inviata al CEO. Motivo: ${dati.motivo}`);
    await avvisa(tx, io, { ruoli: ["ceo"] }, `Richiesta di disattivazione del cliente ${c.nome} (${c.codice}) da ${io.nome}`, "/approvazioni");
    return `Richiesta di disattivazione di ${c.codice} inviata al CEO`;
  });
}

async function clienteDaRiattivare(tx: Tx, id: number) {
  const [c] = await tx.select().from(clienti).where(eq(clienti.id, id)).for("update");
  if (!c) throw new Avviso("Cliente non trovato.");
  if (!c.disattivatoIl) throw new Avviso(`${c.nome} è già attivo.`);
  return c;
}

async function riattiva(tx: Tx, io: Persona, c: typeof clienti.$inferSelect, motivo: string) {
  await tx.update(clienti).set({ disattivatoIl: null, disattivatoDaId: null, motivoDisattivazione: "" }).where(eq(clienti.id, c.id));
  await annota(tx, io, { clienteId: c.id }, `Cliente riattivato da ${io.nome}. Motivo: ${motivo}`);
}

/** Un commerciale chiede di riattivare un cliente disattivato: decide il CEO in Approvazioni. */
export async function chiediRiattivazione(dati: FormData) {
  return esegui(["comm"], z.object({ id: idRiga, motivo }), dati, async ({ tx, io, dati }) => {
    const c = await clienteDaRiattivare(tx, dati.id);
    if (await richiestaInAttesa(tx, c.id)) throw new Avviso(`Per ${c.nome} c'è già una richiesta di riattivazione in attesa del CEO.`);
    await tx.insert(richiesteCliente).values({ clienteId: c.id, tipo: "Riattivazione", richiedenteId: io.id, motivo: dati.motivo });
    await annota(tx, io, { clienteId: c.id }, `Richiesta di riattivazione inviata al CEO. Motivo: ${dati.motivo}`);
    await avvisa(tx, io, { ruoli: ["ceo"] }, `Richiesta di riattivazione del cliente ${c.nome} (${c.codice}) da ${io.nome}`, "/approvazioni");
    return `Richiesta di riattivazione di ${c.codice} inviata al CEO`;
  });
}

/** Il CEO approva o rifiuta una richiesta di disattivazione o di riattivazione. */
export async function decidiRichiestaCliente(dati: FormData) {
  const schema = z.object({ id: idRiga, esito: z.enum(["Approvata", "Rifiutata"]), commento: facoltativo(500) });
  return esegui(["ceo"], schema, dati, async ({ tx, io, dati }) => {
    const [r] = await tx.select().from(richiesteCliente).where(eq(richiesteCliente.id, dati.id)).for("update");
    if (!r) throw new Avviso("Richiesta non trovata.");
    if (r.stato !== "In attesa CEO") throw new Avviso(`La richiesta è già «${r.stato}»: ricarica la pagina.`);
    const si = dati.esito === "Approvata";
    const nome = r.tipo.toLowerCase();
    if (!si && !dati.commento) throw new Avviso(`Per rifiutare scrivi un commento per chi ha chiesto la ${nome}.`);
    let c: typeof clienti.$inferSelect;
    if (si && r.tipo === "Disattivazione") {
      // i controlli si rifanno adesso: nel frattempo il cliente può avere aperto altre pratiche
      c = await clienteDaDisattivare(tx, r.clienteId);
      await disattiva(tx, io, c, r.motivo);
    } else if (si) {
      c = await clienteDaRiattivare(tx, r.clienteId);
      await riattiva(tx, io, c, r.motivo);
    } else {
      [c] = await tx.select().from(clienti).where(eq(clienti.id, r.clienteId));
      await annota(tx, io, { clienteId: c.id }, `Richiesta di ${nome} rifiutata dal CEO ${io.nome}: ${dati.commento}`);
    }
    await tx.update(richiesteCliente).set({ stato: dati.esito, decisoDaId: io.id, decisoIl: new Date(), commento: dati.commento }).where(eq(richiesteCliente.id, r.id));
    await avvisa(
      tx,
      io,
      { persone: [r.richiedenteId] },
      si ? `${r.tipo} di ${c.nome} (${c.codice}) approvata dal CEO` : `${r.tipo} di ${c.nome} (${c.codice}) rifiutata dal CEO: ${dati.commento}`,
      `/clienti/${c.codice}`,
    );
    return si ? `Cliente ${c.codice} ${r.tipo === "Disattivazione" ? "disattivato" : "riattivato"}` : `${r.tipo} di ${c.codice} rifiutata`;
  });
}

/** Solo il CEO riattiva, con un motivo. */
export async function riattivaCliente(dati: FormData) {
  return esegui(["ceo"], z.object({ id: idRiga, motivo }), dati, async ({ tx, io, dati }) => {
    const c = await clienteDaRiattivare(tx, dati.id);
    await riattiva(tx, io, c, dati.motivo);
    await chiudiRichiesta(tx, io, c, "Riattivazione", "Riattivato direttamente dal CEO");
    return `Cliente ${c.codice} riattivato`;
  });
}

export async function aggiungiNota(dati: FormData) {
  return esegui(CLIENTI, z.object({ id: idRiga, nota: testo("Nota", 1000) }), dati, async ({ tx, io, dati }) => {
    await annota(tx, io, { clienteId: dati.id }, dati.nota);
    return "Nota salvata";
  });
}

/* ---------- Trattative ---------- */

const fase = z.enum(FASI.map((f) => f.id));

const campiTrattativa = {
  clienteId: idRiga,
  titolo: testo("Oggetto"),
  valore: importo("Valore stimato"),
  prossimaAzione: facoltativo(),
  entro: data("Scadenza").or(z.literal("").transform(() => null)),
  // id separati da virgola: sono tutti i preventivi collegati, vuoto = nessuno; se il campo manca restano com'erano
  preventivi: z
    .string()
    .regex(/^(\d{1,9}(,\d{1,9})*)?$/, "Preventivi collegati non validi")
    .transform((v) => (v ? [...new Set(v.split(",").map(Number))] : []))
    .optional(),
};

/** Trattativa bloccata per la modifica: solo il responsabile o il CEO, e solo se non è in archivio. */
async function trattativaPerModifica(tx: Tx, io: Persona, id: number) {
  const [t] = await tx.select().from(trattative).where(eq(trattative.id, id)).for("update");
  if (!t || !puoModificareTrattativa(io.ruolo, io.id, t.responsabileId)) throw new Avviso("Trattativa non disponibile o modifica non autorizzata.");
  if (t.archiviatoIl) throw new Avviso("La trattativa è archiviata: ripristinala prima di modificarla.");
  return t;
}

/**
 * I preventivi della trattativa dopo il salvataggio: devono essere del suo cliente e non appartenere a un'altra.
 * Senza una scelta restano quelli di adesso, che però devono andare ancora bene (il cliente può essere cambiato).
 */
async function preventiviScelti(tx: Tx, clienteId: number, scelti: number[] | undefined, trattativaId?: number) {
  const attuali = trattativaId ? await tx.select().from(preventivi).where(eq(preventivi.trattativaId, trattativaId)).for("update") : [];
  const ids = scelti ?? attuali.map((p) => p.id);
  const dopo = ids.length ? await tx.select().from(preventivi).where(inArray(preventivi.id, ids)).orderBy(preventivi.id).for("update") : [];
  if (dopo.length < ids.length) throw new Avviso("Preventivo da collegare non trovato: ricarica la pagina.");
  for (const p of dopo) {
    if (p.clienteId !== clienteId) throw new Avviso(`Il preventivo ${p.codice} è di un altro cliente: si collegano solo quelli del cliente della trattativa.`);
    if (!p.trattativaId || p.trattativaId === trattativaId) continue;
    const [altra] = await tx.select().from(trattative).where(eq(trattative.id, p.trattativaId));
    throw new Avviso(`Il preventivo ${p.codice} è già collegato alla trattativa «${altra.titolo}»${altra.archiviatoIl ? ", in archivio" : ""}.`);
  }
  return { dopo, nuovi: dopo.filter((p) => !p.trattativaId), tolti: attuali.filter((p) => !ids.includes(p.id)) };
}

/** Scrive i collegamenti cambiati e li annota nello storico di ogni preventivo. */
async function collega(tx: Tx, io: Persona, t: { id: number; titolo: string }, { nuovi, tolti }: Pick<Awaited<ReturnType<typeof preventiviScelti>>, "nuovi" | "tolti">) {
  for (const p of nuovi) {
    await tx.update(preventivi).set({ trattativaId: t.id }).where(eq(preventivi.id, p.id));
    await annota(tx, io, { preventivoId: p.id }, `Collegato alla trattativa «${t.titolo}»`);
  }
  for (const p of tolti) {
    await tx.update(preventivi).set({ trattativaId: null }).where(eq(preventivi.id, p.id));
    await annota(tx, io, { preventivoId: p.id }, `Scollegato dalla trattativa «${t.titolo}»`);
  }
}

const perControllo = (elenco: (typeof preventivi.$inferSelect)[]) => elenco.map((p) => ({ codice: p.codice, stato: p.stato, archiviato: !!p.archiviatoIl }));

export async function creaTrattativa(dati: FormData) {
  return esegui(VENDITE, z.object(campiTrattativa), dati, async ({ tx, io, dati: { preventivi: scelti, ...campi } }) => {
    await richiediClienteAttivo(tx, campi.clienteId);
    const collegamenti = await preventiviScelti(tx, campi.clienteId, scelti);
    const [t] = await tx.insert(trattative).values({ ...campi, responsabileId: io.id }).returning();
    await collega(tx, io, t, collegamenti);
    return "Trattativa creata";
  });
}

/** Modifica dalla finestra che si apre cliccando la scheda, fase compresa; il responsabile ha il suo comando. */
export async function modificaTrattativa(dati: FormData) {
  return esegui(VENDITE, z.object({ ...campiTrattativa, fase, id: idRiga, ...versioneLetta }), dati, async ({ tx, io, dati: { id, aggiornatoIl, cambiati, preventivi: scelti, ...campi } }) => {
    const attuale = await trattativaPerModifica(tx, io, id);
    if (campi.clienteId !== attuale.clienteId) await richiediClienteAttivo(tx, campi.clienteId);
    const collegamenti = await preventiviScelti(tx, campi.clienteId, scelti, id);
    // il controllo vale con i preventivi scelti adesso: si può collegarne uno e spostare in un solo salvataggio
    const blocco = bloccoFase(attuale.fase, campi.fase, perControllo(collegamenti.dopo));
    if (blocco) throw new Avviso(blocco);
    await salvaSeNonCambiato(tx, io, trattative, eq(trattative.id, id), { aggiornatoIl, cambiati }, campi, { nome: `Trattativa «${attuale.titolo}»`, href: "/trattative" });
    await collega(tx, io, { id, titolo: campi.titolo }, collegamenti);
    return `Trattativa «${campi.titolo}» aggiornata`;
  });
}

export async function spostaTrattativa(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga, fase, ...versioneLetta }), dati, async ({ tx, io, dati }) => {
    const attuale = await trattativaPerModifica(tx, io, dati.id);
    const blocco = bloccoFase(attuale.fase, dati.fase, perControllo(await tx.select().from(preventivi).where(eq(preventivi.trattativaId, attuale.id))));
    if (blocco) throw new Avviso(blocco);
    if (attuale.fase !== dati.fase) {
      await salvaSeNonCambiato(tx, io, trattative, eq(trattative.id, dati.id), dati, { fase: dati.fase }, { nome: `Trattativa «${attuale.titolo}»`, href: "/trattative" });
    }
    return "Trattativa spostata";
  });
}

/* ---------- Preventivi ---------- */

/** Trattativa scelta per un nuovo preventivo: aperta, dello stesso cliente e modificabile da chi crea il preventivo. */
async function trattativaPerPreventivo(tx: Tx, io: Persona, id: number, clienteId: number) {
  const [t] = await tx.select().from(trattative).where(eq(trattative.id, id)).for("update");
  if (!t || !puoModificareTrattativa(io.ruolo, io.id, t.responsabileId)) throw new Avviso("Trattativa non disponibile o modifica non autorizzata.");
  if (t.clienteId !== clienteId) throw new Avviso(`La trattativa «${t.titolo}» è di un altro cliente.`);
  if (t.archiviatoIl) throw new Avviso("La trattativa è archiviata: ripristinala prima di collegarla.");
  if (trattativaConclusa(t.fase)) throw new Avviso(`La trattativa «${t.titolo}» è conclusa: non riceve nuovi preventivi.`);
  return t;
}

const nuovaVersione = (io: Persona) => ({ aggiornatoIl: sql`greatest(now(), ${trattative.aggiornatoIl} + interval '1 millisecond')`, aggiornatoDaId: io.id });

/** Porta avanti la trattativa collegata dopo l'invio o l'accettazione del preventivo; le archiviate e le concluse restano ferme. */
async function aggiornaTrattativaCollegata(tx: Tx, io: Persona, p: typeof preventivi.$inferSelect, passo: "inviato" | "accettato") {
  if (!p.trattativaId) return;
  const [t] = await tx.select().from(trattative).where(eq(trattative.id, p.trattativaId)).for("update");
  const fase = t && !t.archiviatoIl ? faseDopoPreventivo(t.fase, passo) : null;
  if (!t || !fase) return;
  // nuova versione della scheda: chi l'aveva aperta prima non salva sopra questo cambio (#62)
  await tx
    .update(trattative)
    .set({ fase, ...nuovaVersione(io) })
    .where(eq(trattative.id, t.id));
  const nome = FASI.find((f) => f.id === fase)?.nome ?? fase;
  await annota(tx, io, { preventivoId: p.id }, `Trattativa «${t.titolo}» spostata in «${nome}»`);
}

const MODELLI = {
  custom: ["CPU-I7-14", "RAM-32-D5", "SSD-NV-2T", "GPU-4070S", "PSU-850G", "CASE-PRO", "LIC-W11P", "SRV-BUILD"].map((c) => [c, 1] as const),
  peri: [["MON-27Q", 2], ["KEY-MECH", 2]] as const,
  vuoto: [] as const,
};

const MODIFICABILI: StatoPreventivo[] = ["Bozza", "Rifiutato"];

function richiediNonArchiviato(p: typeof preventivi.$inferSelect) {
  if (p.archiviatoIl) throw new Avviso(`Il preventivo ${p.codice} è archiviato: ripristinalo prima di modificarlo.`);
}

/** Preventivo bloccato per la modifica; #61: solo il responsabile o il CEO. */
async function preventivo(tx: Tx, io: Persona, id: number, stati: StatoPreventivo[]) {
  // for update: due persone non possono cambiare stato allo stesso preventivo insieme
  const [p] = await tx.select().from(preventivi).where(eq(preventivi.id, id)).for("update");
  if (!p) throw new Avviso("Preventivo non trovato.");
  if (!puoModificarePreventivo(io.ruolo, io.id, p.responsabileId)) throw new Avviso(SOLO_CONSULTAZIONE);
  richiediNonArchiviato(p);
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
    modello: z.string().regex(/^(custom|peri|vuoto|m-\d+)$/, "Modello non valido"),
    titolo: testo("Titolo proposta"),
    trattativaId: idRiga.or(z.literal("").transform(() => null)).optional(),
  });
  return esegui(VENDITE, schema, dati, async ({ tx, io, dati }) => {
    await richiediClienteAttivo(tx, dati.clienteId);
    const trattativa = dati.trattativaId ? await trattativaPerPreventivo(tx, io, dati.trattativaId, dati.clienteId) : null;
    // versione nuova della trattativa: una finestra rimasta aperta altrove non può togliere il collegamento senza saperlo
    if (trattativa) await tx.update(trattative).set(nuovaVersione(io)).where(eq(trattative.id, trattativa.id));
    const anno = oggi().slice(0, 4);
    const codice = `PV-${anno}-${cifre(await prossimo(tx, `PV-${anno}`), 3)}`;
    const [p] = await tx.insert(preventivi).values({ codice, clienteId: dati.clienteId, trattativaId: trattativa?.id ?? null, responsabileId: trattativa?.responsabileId ?? io.id, titolo: dati.titolo, scadenza: aggiungiGiorni(oggi(), GIORNI_SCADENZA) }).returning();
    let nota = trattativa ? `Preventivo creato per la trattativa «${trattativa.titolo}»` : "Preventivo creato";
    let avvisoSaltati = "";
    if (dati.modello.startsWith(PREFISSO_MODELLO)) {
      const { modello, voci, saltati } = await vociDaModello(tx, Number(dati.modello.slice(PREFISSO_MODELLO.length)));
      if (voci.length) await tx.insert(preventivoRighe).values(voci.map((v) => ({ ...v, preventivoId: p.id })));
      nota = `${nota} dal modello «${modello.nome}»${saltati.length ? ` · non copiati perché archiviati: ${saltati.join(", ")}` : ""}`;
      if (saltati.length) avvisoSaltati = ` (${saltati.length} ${saltati.length === 1 ? "articolo archiviato non copiato" : "articoli archiviati non copiati"})`;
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
  return esegui(VENDITE, z.object({ id: idRiga, codice: testo("Articolo", 60) }), dati, async ({ tx, io, dati }) => {
    await preventivo(tx, io, dati.id, MODIFICABILI);
    const [a] = await tx.select().from(articoli).where(eq(articoli.codice, dati.codice));
    if (!a) throw new Avviso("Articolo non trovato.");
    if (!a.attivo) throw new Avviso("Articolo archiviato: non si può aggiungere ai preventivi.");
    const [esistente] = await tx
      .select()
      .from(preventivoRighe)
      .where(and(eq(preventivoRighe.preventivoId, dati.id), eq(preventivoRighe.articoloCodice, a.codice)));
    if (esistente) await tx.update(preventivoRighe).set({ qty: esistente.qty + 1 }).where(eq(preventivoRighe.id, esistente.id));
    else await tx.insert(preventivoRighe).values({ preventivoId: dati.id, articoloCodice: a.codice, descrizione: a.nome, prezzo: a.prezzo, costo: a.costo, qty: 1 });
    return "Voce aggiunta";
  });
}

const percentuale = z.coerce.number({ error: "Sconto: numero non valido" }).min(0, "Sconto: minimo 0%").max(50, "Sconto: massimo 50%");

const campiVoce = {
  id: idRiga,
  descrizione: testo("Descrizione", 300),
  genere: z.enum(["prodotto", "servizio"], "Scegli se è un prodotto o un servizio"),
  prezzo: importo("Prezzo unitario"),
  costo: importo("Costo unitario"),
  qty: intero("Quantità", 1, 9999),
  sconto: percentuale,
};

/** Voce scritta a mano, per quello che non è in catalogo: non passa dal magazzino e può ripetersi. */
export async function aggiungiVocePersonalizzata(dati: FormData) {
  return esegui(VENDITE, z.object(campiVoce), dati, async ({ tx, io, dati: { id, genere, ...campi } }) => {
    await preventivo(tx, io, id, MODIFICABILI);
    await tx.insert(preventivoRighe).values({ ...campi, preventivoId: id, servizio: genere === "servizio" });
    return `Voce «${campi.descrizione}» aggiunta`;
  });
}

/** Di una voce personalizzata si cambia tutto; quelle del catalogo conservano descrizione e prezzo copiati. */
export async function modificaVocePersonalizzata(dati: FormData) {
  return esegui(VENDITE, z.object({ ...campiVoce, rigaId: idRiga, ...versioneLetta }), dati, async ({ tx, io, dati: { id, rigaId, genere, aggiornatoIl, cambiati, ...campi } }) => {
    const p = await preventivo(tx, io, id, MODIFICABILI);
    const riga = and(eq(preventivoRighe.id, rigaId), eq(preventivoRighe.preventivoId, id));
    const [attuale] = await tx.select().from(preventivoRighe).where(riga);
    if (attuale?.articoloCodice) throw new Avviso("Questa voce viene dal catalogo: si cambiano solo quantità e sconto.");
    await salvaSeNonCambiato(tx, io, preventivoRighe, riga, { aggiornatoIl, cambiati }, { ...campi, servizio: genere === "servizio" }, { nome: `Preventivo ${p.codice}`, href: `/preventivi/${p.codice}` });
    return `Voce «${campi.descrizione}» aggiornata`;
  });
}

export async function salvaVoce(dati: FormData) {
  // i due campi si salvano separatamente: si aggiorna solo quello ricevuto
  const schema = z.object({
    id: idRiga,
    rigaId: idRiga,
    qty: intero("Quantità", 1, 9999).optional(),
    sconto: percentuale.optional(),
    ...versioneLetta,
  });
  return esegui(VENDITE, schema, dati, async ({ tx, io, dati }) => {
    const p = await preventivo(tx, io, dati.id, MODIFICABILI);
    if (dati.qty === undefined && dati.sconto === undefined) throw new Avviso("Nessuna modifica da salvare.");
    const riga = and(eq(preventivoRighe.id, dati.rigaId), eq(preventivoRighe.preventivoId, dati.id));
    await salvaSeNonCambiato(tx, io, preventivoRighe, riga, dati, { qty: dati.qty, sconto: dati.sconto }, { nome: `Preventivo ${p.codice}`, href: `/preventivi/${p.codice}` });
    return "Voce aggiornata";
  });
}

export async function rimuoviVoce(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga, rigaId: idRiga }), dati, async ({ tx, io, dati }) => {
    await preventivo(tx, io, dati.id, MODIFICABILI);
    await tx.delete(preventivoRighe).where(and(eq(preventivoRighe.id, dati.rigaId), eq(preventivoRighe.preventivoId, dati.id)));
    return "Voce rimossa";
  });
}

export async function confermaPreventivo(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const p = await preventivo(tx, io, dati.id, MODIFICABILI);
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
    const p = await preventivo(tx, io, dati.id, ["In approvazione CEO"]);
    const si = dati.esito === "Approvato";
    await cambiaStato(tx, io, p.id, { stato: dati.esito }, si ? `Approvato dal CEO ${io.nome}` : "Rifiutato dal CEO: margine o sconto non autorizzato");
    await avvisa(tx, io, { persone: [p.responsabileId] }, si ? `Preventivo ${p.codice} approvato dal CEO: pronto per l'invio` : `Preventivo ${p.codice} respinto dal CEO`, `/preventivi/${p.codice}`);
    return `Preventivo ${p.codice} ${si ? "approvato" : "respinto"}`;
  });
}

// Registra l'invio fatto a mano: l'app non spedisce email ai clienti.
export async function segnaInviato(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const p = await preventivo(tx, io, dati.id, ["Approvato"]);
    await richiediClientePerEmissione(tx, p.clienteId);
    const [c] = await tx.select().from(clienti).where(eq(clienti.id, p.clienteId));
    await cambiaStato(tx, io, p.id, { stato: "Inviato" }, `PDF inviato via email a ${c.email}`);
    await annota(tx, io, { clienteId: c.id }, `Inviato preventivo ${p.codice} via email`);
    await aggiornaTrattativaCollegata(tx, io, p, "inviato");
    return "Segnato come inviato";
  });
}

export async function accettaPreventivo(dati: FormData) {
  return esegui(VENDITE, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const p = await preventivo(tx, io, dati.id, ["Inviato"]);
    if (scaduto(p.scadenza, oggi())) throw new Avviso(`Preventivo scaduto il ${giorno(p.scadenza!)}: chiedi al CEO di prorogarlo.`);
    const righe = await tx.select().from(preventivoRighe).where(eq(preventivoRighe.preventivoId, p.id)).orderBy(preventivoRighe.id);
    const codice = `OC-${await prossimo(tx, "OC")}`;
    const [o] = await tx.insert(ordini).values({ codice, preventivoId: p.id, clienteId: p.clienteId, titolo: p.titolo }).returning();
    await tx.insert(ordineRighe).values(righe.map((r) => ({ ordineId: o.id, articoloCodice: r.articoloCodice, servizio: r.servizio, descrizione: r.descrizione, qty: r.qty })));
    await annota(tx, io, { ordineId: o.id }, `Ordine creato da preventivo accettato ${p.codice}`);
    await cambiaStato(tx, io, p.id, { stato: "Accettato" }, `Cliente ha accettato · Generato ordine ${codice}`);
    await aggiornaTrattativaCollegata(tx, io, p, "accettato");
    await avvisa(tx, io, { ruoli: ["mag"] }, `Nuovo ordine ${codice} da preparare e assegnare`, `/ordini/${codice}`);
    return { messaggio: `Ordine ${codice} inviato al Magazziniere`, vai: `/ordini/${codice}` };
  });
}

/**
 * #37: scadenza, preavviso, priorità e note dell'alert di un preventivo.
 * #61: solo il responsabile o il CEO; oltre 30 giorni dalla data del preventivo, o se è già scaduto,
 * la nuova data va al CEO (gli altri campi si salvano subito). Ogni cambio di data resta nello storico.
 */
export async function salvaScadenza(dati: FormData) {
  const schema = z.object({
    id: idRiga,
    scadenza: data("Scadenza"),
    promemoriaGiorni: intero("Avviso giorni prima", 0, 60),
    priorita: z.enum(PRIORITA_ALERT, "Priorità non valida"),
    notaScadenza: facoltativo(1000),
    motivo: facoltativo(500),
    ...versioneLetta,
  });
  return esegui(VENDITE, schema, dati, async ({ tx, io, dati: { id, scadenza, motivo, aggiornatoIl, cambiati, ...campi } }) => {
    const [p] = await tx.select().from(preventivi).where(eq(preventivi.id, id)).for("update");
    if (!p) throw new Avviso("Preventivo non trovato.");
    const regola = regolaScadenza({ ruolo: io.ruolo, utenteId: io.id, responsabileId: p.responsabileId, creatoIl: isoData(p.creatoIl), scadenzaAttuale: p.scadenza, nuovaScadenza: scadenza, oggi: oggi() });
    if (regola === "non autorizzato") throw new Avviso(SOLO_CONSULTAZIONE);
    richiediNonArchiviato(p);
    const nuovaData = regola === "consentita" && p.scadenza !== scadenza;
    // nuova data o nuovo preavviso: l'alert ricomincia e avviserà di nuovo al momento giusto
    const ripartire = nuovaData || p.promemoriaGiorni !== campi.promemoriaGiorni;
    const scheda = { nome: `Preventivo ${p.codice}`, href: `/preventivi/${p.codice}` };
    await salvaSeNonCambiato(tx, io, preventivi, eq(preventivi.id, id), { aggiornatoIl, cambiati }, { ...campi, ...(nuovaData && { scadenza }), ...(ripartire && { avvisoScadenza: "" }) }, scheda);
    if (nuovaData) await annota(tx, io, { preventivoId: id }, `Scadenza cambiata da ${dataOVuoto(p.scadenza)} a ${giorno(scadenza)}`);
    if (regola === "consentita") return `Scadenza di ${p.codice} aggiornata`;

    const [aperta] = await tx.select().from(richiesteProroga).where(and(eq(richiesteProroga.preventivoId, id), eq(richiesteProroga.stato, "In attesa CEO")));
    if (aperta) throw new Avviso(`Per ${p.codice} c'è già una proroga al ${giorno(aperta.scadenzaNuova)} in attesa del CEO.`);
    await tx.insert(richiesteProroga).values({ preventivoId: id, scadenzaPrima: p.scadenza, scadenzaNuova: scadenza, motivo, richiedenteId: io.id });
    await annota(tx, io, { preventivoId: id }, `Proroga chiesta al CEO: da ${dataOVuoto(p.scadenza)} a ${giorno(scadenza)}${motivo && `. Motivo: ${motivo}`}`);
    await avvisa(tx, io, { ruoli: ["ceo"] }, `Proroga del preventivo ${p.codice} al ${giorno(scadenza)} da approvare`, "/approvazioni");
    return `Nuova scadenza di ${p.codice} inviata al CEO per l'approvazione`;
  });
}

const dataOVuoto = (d: string | null) => (d ? giorno(d) : "nessuna");

/** Il CEO approva o rifiuta una proroga (#61). */
export async function decidiProroga(dati: FormData) {
  const schema = z.object({ id: idRiga, esito: z.enum(["Approvata", "Rifiutata"]), commento: facoltativo(500) });
  return esegui(["ceo"], schema, dati, async ({ tx, io, dati }) => {
    const [r] = await tx.select().from(richiesteProroga).where(eq(richiesteProroga.id, dati.id)).for("update");
    if (!r) throw new Avviso("Richiesta non trovata.");
    if (r.stato !== "In attesa CEO") throw new Avviso(`La richiesta è già «${r.stato}»: ricarica la pagina.`);
    const si = dati.esito === "Approvata";
    if (!si && !dati.commento) throw new Avviso("Per rifiutare scrivi un commento per chi ha chiesto la proroga.");
    const [p] = await tx.select().from(preventivi).where(eq(preventivi.id, r.preventivoId)).for("update");
    if (si) {
      await tx.update(preventivi).set({ scadenza: r.scadenzaNuova, avvisoScadenza: "" }).where(eq(preventivi.id, p.id));
      await annota(tx, io, { preventivoId: p.id }, `Proroga approvata dal CEO ${io.nome}: scadenza cambiata da ${dataOVuoto(p.scadenza)} a ${giorno(r.scadenzaNuova)}`);
    } else {
      await annota(tx, io, { preventivoId: p.id }, `Proroga al ${giorno(r.scadenzaNuova)} rifiutata dal CEO ${io.nome}: ${dati.commento}`);
    }
    await tx.update(richiesteProroga).set({ stato: dati.esito, decisoDaId: io.id, decisoIl: new Date(), commento: dati.commento }).where(eq(richiesteProroga.id, r.id));
    const esito = si ? "approvata dal CEO" : `rifiutata dal CEO: ${dati.commento}`;
    await avvisa(tx, io, { persone: [r.richiedenteId] }, `Proroga del preventivo ${p.codice} al ${giorno(r.scadenzaNuova)} ${esito}`, `/preventivi/${p.codice}`);
    return `Proroga di ${p.codice} ${si ? "approvata" : "rifiutata"}`;
  });
}

/** #61: il CEO riassegna un preventivo a un altro commerciale, come le trattative (#44). */
export async function assegnaResponsabilePreventivo(dati: FormData) {
  return esegui(["ceo"], z.object({ id: idRiga, responsabileId: idRiga }), dati, async ({ tx, io, dati }) => {
    const [p] = await tx.select().from(preventivi).where(eq(preventivi.id, dati.id)).for("update");
    if (!p) throw new Avviso("Preventivo non trovato.");
    const nuovo = await commercialeAttivo(tx, dati.responsabileId);
    if (p.responsabileId === nuovo.id) return "Responsabile invariato";
    await tx.update(preventivi).set({ responsabileId: nuovo.id }).where(eq(preventivi.id, p.id));
    await annota(tx, io, { preventivoId: p.id }, `Preventivo riassegnato dal CEO a ${nuovo.nome}`);
    await avvisa(tx, io, { persone: [nuovo.id] }, `Ora sei il responsabile del preventivo ${p.codice}`, `/preventivi/${p.codice}`);
    return `Preventivo ${p.codice} assegnato a ${nuovo.nome}`;
  });
}

/* ---------- Duplicazione (#38) ---------- */

export async function duplicaPreventivo(dati: FormData) {
  const schema = z.object({
    id: idRiga,
    clienteId: idRiga,
    titolo: testo("Titolo proposta"),
    aggiornaPrezzi: z.literal("1").optional(),
  });
  return esegui(VENDITE, schema, dati, async ({ tx, io, dati }) => {
    await richiediClienteAttivo(tx, dati.clienteId);
    const { codice, prezziCambiati, vociSaltate } = await duplica(tx, io, { ...dati, aggiornaPrezzi: dati.aggiornaPrezzi === "1" });
    const note = [
      prezziCambiati ? `${prezziCambiati} ${prezziCambiati === 1 ? "prezzo aggiornato" : "prezzi aggiornati"}` : "",
      vociSaltate ? `${vociSaltate} ${vociSaltate === 1 ? "voce non copiata perché archiviata" : "voci non copiate perché archiviate"}` : "",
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
