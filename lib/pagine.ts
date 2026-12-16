/** Elenchi a pagine: dal database arriva solo la pagina che si guarda, mai l'elenco intero. */

export const PER_PAGINA = 25;

export type Pagina<T> = { righe: T[]; totale: number; pagina: number; pagine: number };

/**
 * Legge il totale e le righe di una sola pagina. `richiesta` arriva dall'indirizzo, quindi può essere qualsiasi cosa:
 * se non è un numero vale la prima pagina, se è oltre la fine (es. dopo un'archiviazione) vale l'ultima.
 */
export async function sfoglia<T>(richiesta: string | undefined, conta: PromiseLike<number>, leggi: (limite: number, salta: number) => PromiseLike<T[]>): Promise<Pagina<T>> {
  const voluta = /^[1-9]\d{0,5}$/.test(richiesta ?? "") ? Number(richiesta) : 1;
  const [totale, righe] = await Promise.all([conta, leggi(PER_PAGINA, (voluta - 1) * PER_PAGINA)]);
  const pagine = Math.max(1, Math.ceil(totale / PER_PAGINA));
  if (voluta <= pagine) return { righe, totale, pagina: voluta, pagine };
  return { righe: await leggi(PER_PAGINA, (pagine - 1) * PER_PAGINA), totale, pagina: pagine, pagine };
}

/** Indirizzo con i soli parametri che hanno un valore. */
export function indirizzo(base: string, parametri: Record<string, string | number | undefined>) {
  const p = new URLSearchParams(Object.entries(parametri).flatMap(([k, v]) => (v ? [[k, String(v)]] : [])));
  return p.size ? `${base}?${p}` : base;
}

/** Numeri da mostrare: la prima, l'ultima e quelle vicine; `null` sta per le pagine saltate. */
export function numeriPagina(pagina: number, pagine: number): (number | null)[] {
  const vicine = [...new Set([1, pagina - 1, pagina, pagina + 1, pagine])].filter((n) => n >= 1 && n <= pagine).sort((a, b) => a - b);
  return vicine.flatMap((n, i) => {
    const salto = i ? n - vicine[i - 1] : 1;
    // se ne manca una sola si scrive quella, non i puntini
    return salto === 2 ? [n - 1, n] : salto > 2 ? [null, n] : [n];
  });
}

/** «1 articolo», «312 articoli». */
export const quanti = (n: number, [uno, tanti]: readonly [string, string]) => `${n.toLocaleString("it-IT")} ${n === 1 ? uno : tanti}`;

/** Testo scritto in un filtro, senza spazi ai lati e non infinito. */
export const testoFiltro = (v?: string) => (v ?? "").trim().slice(0, 60);
