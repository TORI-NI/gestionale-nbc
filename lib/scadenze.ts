import type { StatoPreventivo } from "./dominio";

/** Scadenza proposta per un preventivo nuovo e giorni di preavviso dell'alert (#37). */
export const GIORNI_SCADENZA = 15;
export const PROMEMORIA_GIORNI = 3;
export const PRIORITA_ALERT = ["Bassa", "Media", "Alta"] as const;
export const STATI_ALERT = ["Programmato", "In scadenza", "Scaduto", "Chiuso"] as const;

export type StatoAlert = (typeof STATI_ALERT)[number];
export type TipoAlert = "Da emettere" | "Follow-up cliente";
export type Scadenza = { stato: StatoAlert; tipo: TipoAlert; giorni: number | null };

const GIORNO_MS = 86_400_000;
const differenzaGiorni = (da: string, a: string) => Math.round((Date.parse(a) - Date.parse(da)) / GIORNO_MS);

/**
 * Stato dell'alert, calcolato al momento: segue la data e lo stato del preventivo, così non resta mai indietro.
 * Prima dell'invio al cliente l'alert è «Da emettere», dopo è un «Follow-up cliente»; l'accettazione lo chiude.
 */
export function statoScadenza(p: { stato: StatoPreventivo; scadenza: string | null; promemoriaGiorni: number }, oggi: string): Scadenza {
  const tipo: TipoAlert = p.stato === "Inviato" || p.stato === "Accettato" ? "Follow-up cliente" : "Da emettere";
  if (p.stato === "Accettato" || !p.scadenza) return { stato: "Chiuso", tipo, giorni: null };
  const giorni = differenzaGiorni(oggi, p.scadenza);
  const stato: StatoAlert = giorni < 0 ? "Scaduto" : giorni <= p.promemoriaGiorni ? "In scadenza" : "Programmato";
  return { stato, tipo, giorni };
}

const giorniTesto = (n: number) => `${n} ${n === 1 ? "giorno" : "giorni"}`;

/** Testo della notifica al responsabile. */
export function testoAvviso(codice: string, s: Scadenza) {
  const quando = s.stato === "Scaduto" ? `scaduto da ${giorniTesto(-(s.giorni ?? 0))}` : s.giorni === 0 ? "in scadenza oggi" : `in scadenza tra ${giorniTesto(s.giorni ?? 0)}`;
  return `Preventivo ${codice} ${quando} (${s.tipo.toLowerCase()})`;
}
