import { eanValido, normalizzaEan } from "./ean";

/**
 * #101: ripulisce quello che la fotocamera ha letto e dice se è un codice da usare.
 * - Solo cifre: deve essere un EAN-8 o EAN-13 valido. Un UPC-A (12 cifre) diventa EAN-13 con uno 0 davanti.
 * - Altrimenti: un codice articolo interno (lettere, cifre, - . _ /), es. «MON-32U».
 * Le letture sbagliate della fotocamera (cifre a caso) vengono scartate: ritorna null.
 */
export function codiceLetto(testo: string): string | null {
  const pulito = testo.trim();
  if (!pulito) return null;
  const cifre = normalizzaEan(pulito);
  if (/^\d+$/.test(cifre)) {
    if (cifre.length === 12 && eanValido(`0${cifre}`)) return `0${cifre}`;
    return eanValido(cifre) ? cifre : null;
  }
  return /^[A-Za-z0-9][A-Za-z0-9._/-]{1,39}$/.test(pulito) ? pulito : null;
}

export type StatoLettura = { ultimo: string | null; volte: number };
export const LETTURA_VUOTA: StatoLettura = { ultimo: null, volte: 0 };

/** Un codice vale solo se la fotocamera lo legge uguale `volte` volte di fila: evita le letture a metà. */
export function nuovaLettura(stato: StatoLettura, codice: string, volte = 2) {
  const prossimo: StatoLettura = stato.ultimo === codice ? { ultimo: codice, volte: stato.volte + 1 } : { ultimo: codice, volte: 1 };
  return { stato: prossimo, confermato: prossimo.volte >= volte };
}

/** Trova la voce che corrisponde al codice letto: per EAN oppure per codice interno (maiuscole e minuscole uguali). */
export function trovaVoce<T extends { codice: string; ean?: string | null }>(voci: readonly T[], letto: string): T | undefined {
  const cercato = letto.trim().toLowerCase();
  return voci.find((v) => (v.ean ?? "") === letto.trim()) ?? voci.find((v) => v.codice.toLowerCase() === cercato);
}
