import type { Ruolo } from "./dominio";

/** CEO: tutte; commerciale: solo quelle assegnate. Gli altri ruoli non modificano. */
export function puoModificareTrattativa(ruolo: Ruolo, utenteId: number, responsabileId: number): boolean {
  return ruolo === "ceo" || (ruolo === "comm" && utenteId === responsabileId);
}
