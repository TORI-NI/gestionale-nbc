/** Inventario fisico: confronto tra la giacenza del sistema e i pezzi contati sugli scaffali. */

export type ArticoloDaContare = { codice: string; nome: string; qty: number };
export type Differenza = { codice: string; nome: string; sistema: number; contati: number; delta: number };

const INTERO_NON_NEGATIVO = /^\d{1,5}$/;

/** Un campo vuoto vuol dire «non contato»: quell'articolo resta com'è. */
export function differenzeInventario(elenco: readonly ArticoloDaContare[], scritti: Record<string, string>) {
  const differenze: Differenza[] = [];
  const errori: string[] = [];
  let contati = 0;
  for (const a of elenco) {
    const valore = (scritti[a.codice] ?? "").trim();
    if (valore === "") continue;
    if (!INTERO_NON_NEGATIVO.test(valore)) {
      errori.push(a.nome);
      continue;
    }
    contati++;
    const n = Number(valore);
    if (n !== a.qty) differenze.push({ codice: a.codice, nome: a.nome, sistema: a.qty, contati: n, delta: n - a.qty });
  }
  return { differenze, errori, contati, nonContati: elenco.length - contati - errori.length };
}
