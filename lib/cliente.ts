import type { StatoCliente, TIPI_CLIENTE } from "./dominio";

type Anagrafica = { tipo: (typeof TIPI_CLIENTE)[number]; telefono: string; indirizzo: string; piva: string; codiceFiscale: string; sdi: string };

/**
 * Dati obbligatori oltre a nome ed email (#39): servono per contattare il cliente e per intestare
 * preventivi e fatture. Un'azienda ha partita IVA e SDI/PEC (fattura elettronica), un privato il codice fiscale.
 */
const OBBLIGATORI: { etichetta: string; vale: (a: Anagrafica) => string; per?: Anagrafica["tipo"] }[] = [
  { etichetta: "Telefono", vale: (a) => a.telefono },
  { etichetta: "Indirizzo", vale: (a) => a.indirizzo },
  { etichetta: "Partita IVA", vale: (a) => a.piva, per: "Azienda" },
  { etichetta: "Codice SDI o PEC", vale: (a) => a.sdi, per: "Azienda" },
  { etichetta: "Codice fiscale", vale: (a) => a.codiceFiscale, per: "Privato" },
];

/** Nomi dei dati obbligatori che mancano; vuoto se l'anagrafica è completa. */
export const datiMancanti = (a: Anagrafica) => OBBLIGATORI.filter((o) => (!o.per || o.per === a.tipo) && !o.vale(a).trim()).map((o) => o.etichetta);

/** «manca X» oppure «mancano X, Y». */
export const elencoMancanti = (mancanti: string[]) => `${mancanti.length === 1 ? "manca" : "mancano"} ${mancanti.join(", ")}`;

/**
 * Stato del cliente (#64), calcolato dai dati così non resta mai indietro:
 * «Disattivato» se il CEO lo ha disattivato, «Da completare» se manca un dato obbligatorio, altrimenti «Attivo».
 */
export const statoCliente = (c: Anagrafica & { disattivatoIl: Date | null }): StatoCliente =>
  c.disattivatoIl ? "Disattivato" : datiMancanti(c).length ? "Da completare" : "Attivo";

/** Percentuale dei dati obbligatori presenti, contando anche nome ed email (#64). */
export function completezza(c: Anagrafica & { nome: string; email: string }) {
  const richiesti = 2 + OBBLIGATORI.filter((o) => !o.per || o.per === c.tipo).length;
  const presenti = richiesti - datiMancanti(c).length - [c.nome, c.email].filter((v) => !v.trim()).length;
  return Math.round((presenti / richiesti) * 100);
}

/** Giorni interi trascorsi da una data (per «da completare da N giorni»). */
export const giorniDa = (d: Date, adesso = new Date()) => Math.max(0, Math.floor((adesso.getTime() - d.getTime()) / 86_400_000));
