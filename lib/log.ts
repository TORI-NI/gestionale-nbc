import type { Colore } from "./dominio";

/**
 * Tipo di un'attività del log. Il registro conserva solo una frase, quindi il tipo si ricava da lì: così hanno un
 * colore anche le attività già registrate. Vale la prima regola che corrisponde; le stesse espressioni girano nel
 * database per il filtro (server/elenchi.ts), perciò usano solo sintassi comune a JavaScript e Postgres.
 */
export const TIPI_ATTIVITA: readonly { tipo: string; colore: Colore; frase: string }[] = [
  { tipo: "Ripristino", colore: "grn", frase: "^Eliminazione annullata|ripristinat[oaie]|riattivat[oa]|sbloccat[oa]|di nuovo accedere" },
  { tipo: "Rifiuto", colore: "red", frase: "rifiutat[oa]|respint[oa]" },
  { tipo: "Eliminazione", colore: "red", frase: "eliminazione|eliminat[oaie]|rimoss[oaie]" },
  { tipo: "Archivio", colore: "amb", frase: "archiviat[oaie]|disattivat[oa]" },
  { tipo: "Richiesta", colore: "vio", frase: "(al|del) CEO|per l'approvazione|^Richiesta inviata|in attesa|^Task inviato" },
  { tipo: "Approvazione", colore: "grn", frase: "approvat[oa]" },
  { tipo: "Nuovo", colore: "grn", frase: "creat[oa]|aggiunt[oa]|generat[oa]|pubblicat[oa]|^Comunicazione inviata|^Invio al commercialista" },
  { tipo: "Avanzamento", colore: "blu", frase: "^Ordine OC-[0-9]+:|^Assegnato a|^Spedizione|inviat[oa]|pronto|ordinata|arrivat[oa]|caricat[oi]" },
  { tipo: "Modifica", colore: "blu", frase: "aggiornat[oa]|salvat[oaie]|spostat[oa]|assegnat[oa]|trasferit[oi]|corrett[oi]|confermato|responsabile #|attivo$|delega|password|[0-9] pz($|,| \\()" },
];

export const ALTRA_ATTIVITA = { tipo: "Altro", colore: "gry" } as const;

/** Nomi scritti dalle persone e motivi non contano: una trattativa «Account eliminato» non è un'eliminazione. */
export const DA_IGNORARE = ["«[^»]*»", "\\. Motivo: .*$"] as const;

export function tipoAttivita(azione: string): { tipo: string; colore: Colore } {
  const frase = DA_IGNORARE.reduce((t, e) => t.replace(new RegExp(e, "gs"), ""), azione);
  return TIPI_ATTIVITA.find((t) => new RegExp(t.frase, "i").test(frase)) ?? ALTRA_ATTIVITA;
}
