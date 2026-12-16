import type { Ruolo, TipoScheda } from "./dominio";
import { puoModificareAnagrafica } from "./permessi-commerciali";
import { puoModificareTrattativa } from "./permessi-trattative";

/**
 * Chi può archiviare una scheda, ripristinarla e chiederne l'eliminazione: chi la cura, e il CEO.
 * `responsabileId` è il commerciale di riferimento del cliente, il responsabile di trattativa o
 * preventivo, chi ha creato l'evento; articoli e log non hanno un responsabile, conta solo il ruolo.
 */
export function puoArchiviare(tipo: TipoScheda, ruolo: Ruolo, utenteId: number, responsabileId: number | null = null): boolean {
  if (ruolo === "ceo") return true;
  switch (tipo) {
    case "Cliente":
      return responsabileId !== null && puoModificareAnagrafica(ruolo, utenteId, responsabileId);
    case "Trattativa":
    case "Preventivo":
      return responsabileId !== null && puoModificareTrattativa(ruolo, utenteId, responsabileId);
    case "Evento":
      return utenteId === responsabileId;
    case "Articolo":
      return ruolo === "mag";
    case "Log":
      return ruolo === "amm";
  }
}

/** Chi approva le eliminazioni: se le chiede lui, non serve un altro sì. */
export const decideEliminazioni = (ruolo: Ruolo) => ruolo === "ceo";
