import { CENTRALE, type CodiceMagazzino, MAGAZZINI } from "./dominio";

/**
 * Magazzini collegati al Centrale senza tabelle nuove (#76): articoli.qty resta il totale dell'azienda,
 * ogni movimento di un altro magazzino porta il suo codice in testa alla causale, es. «[NEG-FI] Trasferimento…».
 */

/** Causale con il codice del magazzino; il Centrale non ha bisogno del codice. */
export const causaleIn = (magazzino: CodiceMagazzino, testo: string) => (magazzino === CENTRALE ? testo : `[${magazzino}] ${testo}`);

/** Il magazzino di un movimento: il codice tra parentesi quadre, altrimenti il Centrale. */
export function magazzinoDi(causale: string): CodiceMagazzino {
  const codice = /^\[([A-Z0-9-]+)\]/.exec(causale)?.[1];
  return MAGAZZINI.find((m) => m.codice === codice)?.codice ?? CENTRALE;
}

/** Giacenza di ogni magazzino: la somma dei suoi movimenti; il Centrale è il totale meno gli altri. */
export function giacenzePerMagazzino(totale: number, movimenti: { delta: number; causale: string }[]) {
  const qty = new Map<CodiceMagazzino, number>(MAGAZZINI.map((m) => [m.codice, 0]));
  for (const m of movimenti) {
    const dove = magazzinoDi(m.causale);
    if (dove !== CENTRALE) qty.set(dove, qty.get(dove)! + m.delta);
  }
  const altrove = [...qty.values()].reduce((a, b) => a + b, 0);
  qty.set(CENTRALE, totale - altrove);
  return qty;
}

export type StatoMagazzino = { stato: "Disponibile" | "Impegnato" | "Mancante" | "Esaurito"; colore: "grn" | "amb" | "red" | "gry" };

/** Stato di un articolo in un magazzino, rispetto ai pezzi che servono agli ordini ancora da preparare lì. */
export function statoMagazzino(qty: number, servono: number): StatoMagazzino {
  if (servono > qty) return { stato: "Mancante", colore: "red" };
  if (servono > 0) return { stato: "Impegnato", colore: "amb" };
  return qty > 0 ? { stato: "Disponibile", colore: "grn" } : { stato: "Esaurito", colore: "gry" };
}
