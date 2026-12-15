/**
 * Regole di accesso decise dall'azienda (#63). Funzioni pure: le usano il server e i test,
 * le costanti anche il browser (avviso di inattività).
 */

const MINUTO = 60_000;

/** Password sbagliate di fila prima del blocco temporaneo. */
export const LIMITE_TENTATIVI = 5;
/** Durata del blocco temporaneo. */
export const BLOCCO_MS = 5 * MINUTO;
/** Un nuovo errore entro questo tempo dalla fine del blocco temporaneo blocca l'account per sempre. */
export const RECIDIVA_MS = 15 * MINUTO;
/** Una richiesta di sblocco ogni 15 minuti per account, per evitare abusi. */
export const INTERVALLO_RICHIESTE_MS = 15 * MINUTO;

/** Dopo 20 minuti senza clic o tasti la sessione si chiude; l'avviso compare al 19°. */
export const INATTIVITA_MS = 20 * MINUTO;
export const AVVISO_INATTIVITA_MS = 19 * MINUTO;
/**
 * Il browser segnala l'attività al server al massimo ogni 30 secondi: il server concede un minuto
 * in più, così non chiude la sessione prima della pagina aperta.
 */
export const SEGNALA_OGNI_MS = 30_000;
export const MARGINE_SERVER_MS = MINUTO;

export const MESSAGGI = {
  errate: "Email o password non corretti.",
  temporaneo: "Troppi tentativi. Riprova tra 5 minuti.",
  permanente: "Account bloccato per troppi tentativi sbagliati. Premi «Richiedi sblocco» per avvisare l'amministratore.",
  richiesta: "Se l'account è bloccato, la richiesta di sblocco è stata inviata all'amministratore.",
} as const;

export const ESITI_ACCESSO = [
  "Accesso",
  "Uscita",
  "Sessione scaduta",
  "Password errata",
  "Rifiutato: account bloccato",
  "Blocco temporaneo",
  "Blocco permanente",
  "Richiesta sblocco",
  "Sblocco",
] as const;
export type EsitoAccesso = (typeof ESITI_ACCESSO)[number];

export type StatoBlocco = { tentativiFalliti: number; bloccatoFinoA: Date | null; bloccatoPermanente: boolean };
export type Blocco = "libero" | "temporaneo" | "permanente";

/** Prima di controllare la password: l'account si può usare adesso? */
export function bloccoAttivo(s: StatoBlocco | undefined, ora: Date): Blocco {
  if (!s) return "libero";
  if (s.bloccatoPermanente) return "permanente";
  if (s.bloccatoFinoA && ora < s.bloccatoFinoA) return "temporaneo";
  return "libero";
}

/**
 * Dopo una password sbagliata (fuori da un blocco). Regola 1: al 5° errore blocco di 5 minuti.
 * Regola 2: un solo errore entro 15 minuti dalla fine di quel blocco rende il blocco permanente.
 */
export function dopoErrore(s: StatoBlocco | undefined, ora: Date): { stato: StatoBlocco; blocco: Blocco } {
  const fine = s?.bloccatoFinoA;
  if (fine && ora.getTime() < fine.getTime() + RECIDIVA_MS) {
    return { stato: { tentativiFalliti: 0, bloccatoFinoA: fine, bloccatoPermanente: true }, blocco: "permanente" };
  }
  const tentativi = (s?.tentativiFalliti ?? 0) + 1;
  if (tentativi >= LIMITE_TENTATIVI) {
    return { stato: { tentativiFalliti: 0, bloccatoFinoA: new Date(ora.getTime() + BLOCCO_MS), bloccatoPermanente: false }, blocco: "temporaneo" };
  }
  return { stato: { tentativiFalliti: tentativi, bloccatoFinoA: null, bloccatoPermanente: false }, blocco: "libero" };
}

/** Il pulsante «Sblocca» si attiva solo con un blocco permanente e una richiesta dell'utente. */
export const sbloccabile = (s: { bloccatoPermanente: boolean; sbloccoRichiestoIl: Date | null } | undefined) =>
  !!s?.bloccatoPermanente && !!s.sbloccoRichiestoIl;

/** Lato server: la sessione è scaduta per inattività? (con il margine per la segnalazione del browser) */
export const inattivo = (ultimaAttivita: number | null, ora: number) => ultimaAttivita === null || ora - ultimaAttivita > INATTIVITA_MS + MARGINE_SERVER_MS;
