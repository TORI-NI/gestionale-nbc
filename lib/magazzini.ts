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

/**
 * Trasferimento da proporre per un articolo guardato in un magazzino: se lì mancano pezzi li porta da chi ne ha di più,
 * altrimenti manda fuori quelli che ci sono. `null` se non c'è niente da spostare: nessun pezzo, o nessuno che possa dare
 * quelli che mancano (mandare via i pochi rimasti peggiorerebbe le cose).
 */
export function trasferimentoProposto(giacenze: ReadonlyMap<CodiceMagazzino, number>, qui: CodiceMagazzino, mancano: number) {
  const altri = MAGAZZINI.map((m) => m.codice).filter((m) => m !== qui);
  const fornito = altri.reduce((a, b) => ((giacenze.get(b) ?? 0) > (giacenze.get(a) ?? 0) ? b : a));
  const altrove = giacenze.get(fornito) ?? 0;
  if (altrove > 0 && (mancano > 0 || (giacenze.get(qui) ?? 0) <= 0)) return { da: fornito, a: qui, qty: Math.min(Math.max(mancano, 1), altrove) };
  return mancano <= 0 && (giacenze.get(qui) ?? 0) > 0 ? { da: qui, a: qui === CENTRALE ? altri[0] : CENTRALE, qty: 1 } : null;
}
