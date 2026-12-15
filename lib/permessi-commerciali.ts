import type { Ruolo } from "./dominio";
import { aggiungiGiorni } from "./formato";
import { puoModificareTrattativa } from "./permessi-trattative";

/** #61: stessa regola delle trattative (#43): il CEO tutti, il commerciale solo quelli di cui è responsabile. */
export const puoModificarePreventivo = puoModificareTrattativa;

export const SOLO_CONSULTAZIONE = "Preventivo di un altro commerciale: puoi solo consultarlo.";

/* ---------- Clienti ---------- */

/** Nome, recapiti, indirizzo e canale: commerciale di riferimento, Amministrazione e CEO. */
export function puoModificareAnagrafica(ruolo: Ruolo, utenteId: number, responsabileId: number): boolean {
  return ruolo === "ceo" || ruolo === "amm" || (ruolo === "comm" && utenteId === responsabileId);
}

/** Partita IVA, codice fiscale e SDI/PEC dopo la creazione: solo Amministrazione e CEO (RF04). */
export const puoModificareDatiFiscali = (ruolo: Ruolo) => ruolo === "ceo" || ruolo === "amm";

export const DATI_FISCALI = { piva: "Partita IVA", codiceFiscale: "Codice fiscale", sdi: "SDI / PEC" } as const;
export type CampoFiscale = keyof typeof DATI_FISCALI;

/**
 * Cambiare partita IVA o codice fiscale di un cliente che ha già ordini tocca documenti emessi:
 * serve il CEO, a meno che non sia lui a farlo.
 */
export const serveApprovazioneFiscale = (ruolo: Ruolo, campo: CampoFiscale, haOrdini: boolean) => ruolo !== "ceo" && campo !== "sdi" && haOrdini;

/* ---------- Scadenza dei preventivi ---------- */

/** Oltre questi giorni dalla data del preventivo la proroga del responsabile va approvata dal CEO. */
export const GIORNI_PROROGA = 30;

export type RegolaScadenza = "consentita" | "serve il CEO" | "non autorizzato";

/**
 * Chi può cambiare la data di scadenza e quando serve il CEO (#61). Date in formato AAAA-MM-GG.
 * Un preventivo già scaduto si proroga solo con il CEO, così i prezzi vengono ricontrollati.
 */
export function regolaScadenza(r: {
  ruolo: Ruolo;
  utenteId: number;
  responsabileId: number;
  creatoIl: string;
  scadenzaAttuale: string | null;
  nuovaScadenza: string;
  oggi: string;
}): RegolaScadenza {
  if (r.ruolo === "ceo") return "consentita";
  if (!puoModificarePreventivo(r.ruolo, r.utenteId, r.responsabileId)) return "non autorizzato";
  if (r.nuovaScadenza === r.scadenzaAttuale) return "consentita";
  if (r.scadenzaAttuale && r.scadenzaAttuale < r.oggi) return "serve il CEO";
  return r.nuovaScadenza > aggiungiGiorni(r.creatoIl, GIORNI_PROROGA) ? "serve il CEO" : "consentita";
}

/** Un preventivo scaduto non si accetta e non diventa ordine. */
export const scaduto = (scadenza: string | null, oggi: string) => !!scadenza && scadenza < oggi;
