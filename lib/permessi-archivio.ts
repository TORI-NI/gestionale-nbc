import type { Ruolo, TipoScheda } from "./dominio";
import { puoModificareAnagrafica } from "./permessi-commerciali";
import { puoModificareTrattativa } from "./permessi-trattative";

/**
 * Chi può archiviare una scheda, ripristinarla e chiederne l'eliminazione: chi la cura, e il CEO.
 * `responsabileId` è il commerciale di riferimento del cliente, il responsabile di trattativa o
 * preventivo, chi ha creato l'evento; gli articoli non hanno un responsabile, conta solo il ruolo.
 */
export function puoArchiviare(tipo: TipoScheda, ruolo: Ruolo, utenteId: number, responsabileId: number | null = null, tipoEvento?: string): boolean {
  if (ruolo === "ceo") return true;
  switch (tipo) {
    case "Cliente":
      return responsabileId !== null && puoModificareAnagrafica(ruolo, utenteId, responsabileId);
    case "Trattativa":
    case "Preventivo":
      return responsabileId !== null && puoModificareTrattativa(ruolo, utenteId, responsabileId);
    case "Evento":
      return utenteId === responsabileId || (ruolo === "amm" && tipoEvento === "Amministrazione");
    case "Articolo":
    case "Ordine":
      return ruolo === "mag";
  }
}

/** #87: chi l'ha creato, il CEO e, per gli eventi amministrativi, l'Amministrazione modificano, archiviano ed eliminano un evento. */
export const puoGestireEvento = (ruolo: Ruolo, utenteId: number, e: { staffId: number; tipo: string }) => puoArchiviare("Evento", ruolo, utenteId, e.staffId, e.tipo);

/** #95: un cliente archiviato passa al CEO: solo lui lo vede, lo ripristina e lo elimina. Per le altre schede vale `puoArchiviare`. */
export const soloCeoInArchivio = (tipo: TipoScheda) => tipo === "Cliente";

/** Chi approva le eliminazioni: se le chiede lui, non serve un altro sì. */
export const decideEliminazioni = (ruolo: Ruolo) => ruolo === "ceo";
