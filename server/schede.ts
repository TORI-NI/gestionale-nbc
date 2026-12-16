import "server-only";
import { and, countDistinct, eq, gte, ne, notLike } from "drizzle-orm";
import type { Tx } from "@/db";
import {
  articoli,
  clienti,
  commercialistaLog,
  ddt,
  eventi,
  modelloRighe,
  modificheFiscali,
  movimenti,
  ordineRighe,
  ordini,
  preventivi,
  preventivoRighe,
  richiesteAcquisto,
  richiesteCliente,
  richiesteModifica,
  richiesteProroga,
  storico,
  trattative,
} from "@/db/schema";
import type { TipoScheda } from "@/lib/dominio";
import { giorno, isoData } from "@/lib/formato";
import type { Persona } from "@/lib/sessione";
import { Avviso, annota, avvisa } from "./esegui";
import { GIACENZA_INIZIALE, RETTIFICA } from "./magazzino";
import { richiediSenzaPratiche } from "./pratiche";

/** Una scheda letta e bloccata nella transazione, con le sole operazioni che cambiano da un tipo all'altro. */
export type Scheda = {
  /** Come compare nei messaggi e nelle richieste al CEO. */
  nome: string;
  /** Accordo del participio: archiviato, archiviata, archiviate. */
  desinenza: "o" | "a" | "e";
  href: string;
  riferimenti: string[];
  responsabileId: number | null;
  /** Solo per gli eventi: quelli di tipo «Amministrazione» li gestisce anche l'Amministrazione (#87). */
  tipoEvento?: string;
  archiviata: boolean;
  /** Cronologia della scheda, se ne ha una. */
  storico?: { clienteId: number } | { preventivoId: number } | { ordineId: number };
  /** Cliente a cui la scheda appartiene: conserva la nota dell'eliminazione. */
  clienteId?: number;
  /** Ferma l'archiviazione con un Avviso se c'è qualcosa ancora in corso. */
  primaDiArchiviare?: () => Promise<void>;
  /** Archivia con il motivo indicato; null ripristina. */
  segna: (motivo: string | null) => Promise<unknown>;
  /** Cosa dipende ancora da questa scheda: se c'è qualcosa, non si elimina. */
  legami?: () => Promise<string[]>;
  elimina: () => Promise<unknown>;
};

const idNumerico = (v: string) => (/^\d{1,9}$/.test(v) ? Number(v) : 0);
const quanti = (n: number, uno: string, molti: string) => (n ? [`${n} ${n === 1 ? uno : molti}`] : []);
const firma = (io: Persona, motivo: string | null) =>
  motivo === null ? { archiviatoIl: null, archiviatoDaId: null, motivoArchivio: "" } : { archiviatoIl: new Date(), archiviatoDaId: io.id, motivoArchivio: motivo };

type Carica = (tx: Tx, io: Persona, riferimenti: string[]) => Promise<Scheda | null>;

const cliente: Carica = async (tx, io, [id]) => {
  const [c] = await tx.select().from(clienti).where(eq(clienti.id, idNumerico(id))).for("update");
  if (!c) return null;
  return {
    nome: `Cliente ${c.codice} ${c.nome}`,
    desinenza: "o",
    href: `/clienti/${c.codice}`,
    riferimenti: [id],
    responsabileId: c.responsabileId,
    archiviata: !!c.archiviatoIl,
    storico: { clienteId: c.id },
    primaDiArchiviare: () => richiediSenzaPratiche(tx, c, "archiviare"),
    segna: (motivo) => tx.update(clienti).set(firma(io, motivo)).where(eq(clienti.id, c.id)),
    legami: async () => [
      ...quanti(await tx.$count(trattative, eq(trattative.clienteId, c.id)), "trattativa", "trattative"),
      ...quanti(await tx.$count(preventivi, eq(preventivi.clienteId, c.id)), "preventivo", "preventivi"),
      ...quanti(await tx.$count(ordini, eq(ordini.clienteId, c.id)), "ordine", "ordini"),
    ],
    elimina: async () => {
      await tx.delete(storico).where(eq(storico.clienteId, c.id));
      await tx.delete(richiesteCliente).where(eq(richiesteCliente.clienteId, c.id));
      await tx.delete(modificheFiscali).where(eq(modificheFiscali.clienteId, c.id));
      // gli appuntamenti restano nel calendario di chi li ha presi
      await tx.update(eventi).set({ clienteId: null }).where(eq(eventi.clienteId, c.id));
      await tx.delete(clienti).where(eq(clienti.id, c.id));
    },
  };
};

const trattativa: Carica = async (tx, io, [id]) => {
  const [t] = await tx.select().from(trattative).where(eq(trattative.id, idNumerico(id))).for("update");
  if (!t) return null;
  return {
    nome: `Trattativa «${t.titolo}»`,
    desinenza: "a",
    href: t.archiviatoIl ? "/trattative?tab=archiviate" : "/trattative",
    riferimenti: [id],
    responsabileId: t.responsabileId,
    archiviata: !!t.archiviatoIl,
    clienteId: t.clienteId,
    segna: (motivo) => tx.update(trattative).set(firma(io, motivo)).where(eq(trattative.id, t.id)),
    elimina: () => tx.delete(trattative).where(eq(trattative.id, t.id)),
  };
};

const evento: Carica = async (tx, io, [id]) => {
  const [e] = await tx.select().from(eventi).where(eq(eventi.id, idNumerico(id))).for("update");
  if (!e) return null;
  return {
    nome: `Evento «${e.titolo}» del ${giorno(e.data)}`,
    desinenza: "o",
    href: e.archiviatoIl ? "/calendario?tab=archiviati" : `/calendario?dal=${e.data}`,
    riferimenti: [id],
    responsabileId: e.staffId,
    tipoEvento: e.tipo,
    archiviata: !!e.archiviatoIl,
    segna: (motivo) => tx.update(eventi).set(firma(io, motivo)).where(eq(eventi.id, e.id)),
    elimina: () => tx.delete(eventi).where(eq(eventi.id, e.id)),
  };
};

const preventivo: Carica = async (tx, io, [id]) => {
  const [p] = await tx.select().from(preventivi).where(eq(preventivi.id, idNumerico(id))).for("update");
  if (!p) return null;
  return {
    nome: `Preventivo ${p.codice}`,
    desinenza: "o",
    href: `/preventivi/${p.codice}`,
    riferimenti: [id],
    responsabileId: p.responsabileId,
    archiviata: !!p.archiviatoIl,
    storico: { preventivoId: p.id },
    clienteId: p.clienteId,
    primaDiArchiviare: async () => {
      if (p.stato === "In approvazione CEO") throw new Avviso(`Il preventivo ${p.codice} aspetta la decisione del CEO: si può archiviare dopo.`);
    },
    segna: (motivo) => tx.update(preventivi).set(firma(io, motivo)).where(eq(preventivi.id, p.id)),
    legami: async () => (await tx.select({ codice: ordini.codice }).from(ordini).where(eq(ordini.preventivoId, p.id))).map((o) => `l'ordine ${o.codice}`),
    elimina: async () => {
      await tx.delete(storico).where(eq(storico.preventivoId, p.id));
      await tx.delete(richiesteProroga).where(eq(richiesteProroga.preventivoId, p.id));
      await tx.delete(preventivi).where(eq(preventivi.id, p.id)); // le righe seguono il preventivo
    },
  };
};

const articolo: Carica = async (tx, io, [codice]) => {
  const [a] = await tx.select().from(articoli).where(and(eq(articoli.codice, codice), ne(articoli.tipo, "Servizio"))).for("update");
  if (!a) return null;
  return {
    nome: `Articolo ${a.codice} ${a.nome}`,
    desinenza: "o",
    href: `/inventario/${encodeURIComponent(a.codice)}`,
    riferimenti: [codice],
    responsabileId: null,
    archiviata: !a.attivo,
    segna: (motivo) => tx.update(articoli).set({ attivo: motivo === null, ...firma(io, motivo) }).where(eq(articoli.codice, a.codice)),
    legami: async () => {
      const [{ n: inOrdini }] = await tx.select({ n: countDistinct(ordineRighe.ordineId) }).from(ordineRighe).where(eq(ordineRighe.articoloCodice, a.codice));
      // giacenza iniziale e rettifiche a mano sono correzioni; tutto il resto è merce passata davvero dal magazzino
      const merce = and(eq(movimenti.articoloCodice, a.codice), ne(movimenti.causale, GIACENZA_INIZIALE), notLike(movimenti.causale, `${RETTIFICA}%`));
      return [
        ...(a.qty ? [`${a.qty} pz in magazzino`] : []),
        ...quanti(await tx.$count(preventivoRighe, eq(preventivoRighe.articoloCodice, a.codice)), "preventivo", "preventivi"),
        ...quanti(inOrdini, "ordine", "ordini"),
        ...quanti(await tx.$count(modelloRighe, eq(modelloRighe.articoloCodice, a.codice)), "modello di preventivo", "modelli di preventivo"),
        ...quanti(await tx.$count(richiesteAcquisto, eq(richiesteAcquisto.articoloCodice, a.codice)), "richiesta di acquisto", "richieste di acquisto"),
        ...quanti(await tx.$count(movimenti, merce), "movimento di merce", "movimenti di merce"),
      ];
    },
    elimina: async () => {
      await tx.delete(movimenti).where(eq(movimenti.articoloCodice, a.codice));
      await tx.delete(articoli).where(eq(articoli.codice, a.codice));
    },
  };
};

/**
 * #84: un ordine spedito si archivia; si elimina solo se è nato per errore e non ha ancora mosso niente.
 * Il preventivo torna «Inviato» e chi lo seguiva viene avvisato.
 */
const ordine: Carica = async (tx, io, [id]) => {
  const [o] = await tx.select().from(ordini).where(eq(ordini.id, idNumerico(id))).for("update");
  if (!o) return null;
  return {
    nome: `Ordine ${o.codice}`,
    desinenza: "o",
    href: `/ordini/${o.codice}`,
    riferimenti: [id],
    responsabileId: null,
    archiviata: !!o.archiviatoIl,
    storico: { ordineId: o.id },
    clienteId: o.clienteId,
    primaDiArchiviare: async () => {
      if (o.stato !== "Pronto / Spedito") throw new Avviso(`L'ordine ${o.codice} è ancora in lavorazione: si archivia quando è pronto o spedito.`);
    },
    segna: (motivo) => tx.update(ordini).set(firma(io, motivo)).where(eq(ordini.id, o.id)),
    legami: async () => {
      const inviati = await tx.$count(commercialistaLog, and(eq(commercialistaLog.direzione, "Inviato"), gte(commercialistaLog.data, isoData(o.creatoIl))));
      return [
        ...(o.prelevatoIl ? ["i pezzi già prelevati dal magazzino"] : []),
        ...((await tx.$count(ddt, eq(ddt.ordineId, o.id))) ? ["un DDT"] : []),
        ...((await tx.$count(movimenti, eq(movimenti.ordineId, o.id))) ? ["movimenti di magazzino"] : []),
        ...(inviati ? ["un invio al commercialista dopo l'accettazione"] : []),
      ];
    },
    elimina: async () => {
      await tx.delete(storico).where(eq(storico.ordineId, o.id));
      await tx.delete(richiesteModifica).where(eq(richiesteModifica.ordineId, o.id));
      await tx.delete(ordini).where(eq(ordini.id, o.id)); // le righe seguono l'ordine
      if (!o.preventivoId) return;
      const [p] = await tx.update(preventivi).set({ stato: "Inviato", decisoIl: null }).where(eq(preventivi.id, o.preventivoId)).returning();
      await annota(tx, io, { preventivoId: p.id }, `Ordine ${o.codice} eliminato: il preventivo torna «Inviato»`);
      const persone = [p.responsabileId, ...(o.tecnicoId ? [o.tecnicoId] : [])];
      await avvisa(tx, io, { persone }, `Ordine ${o.codice} eliminato dal CEO: ${p.codice} torna «Inviato»`, `/preventivi/${p.codice}`);
    },
  };
};

const CARICA: Record<TipoScheda, Carica> = { Cliente: cliente, Trattativa: trattativa, Evento: evento, Preventivo: preventivo, Articolo: articolo, Ordine: ordine };

/** Le richieste di eliminazione sul vecchio log (#96) non hanno più una scheda: si chiudono senza eliminare nulla. */
export const caricaScheda = async (tx: Tx, io: Persona, tipo: TipoScheda | "Log", riferimenti: string[]) => (tipo === "Log" ? null : CARICA[tipo](tx, io, riferimenti));
