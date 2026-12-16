import { describe, expect, it } from "vitest";
import { indirizzo, numeriPagina, quanti, sfoglia } from "./pagine";

const elenco = (n: number) => {
  const letti: [number, number][] = [];
  const leggi = async (limite: number, salta: number) => {
    letti.push([limite, salta]);
    return Array.from({ length: n }, (_, i) => i).slice(salta, salta + limite);
  };
  return { letti, sfoglia: (p?: string) => sfoglia(p, Promise.resolve(n), leggi) };
};

describe("pagine da 25", () => {
  it("legge solo la pagina richiesta", async () => {
    const e = elenco(60);
    expect(await e.sfoglia()).toMatchObject({ totale: 60, pagina: 1, pagine: 3 });
    expect((await e.sfoglia("3")).righe).toEqual([50, 51, 52, 53, 54, 55, 56, 57, 58, 59]);
    expect(e.letti).toEqual([[25, 0], [25, 50]]);
  });

  it("una pagina oltre la fine mostra l'ultima, un valore senza senso la prima", async () => {
    expect(await elenco(26).sfoglia("9")).toEqual({ righe: [25], totale: 26, pagina: 2, pagine: 2 });
    for (const p of ["0", "-1", "abc", "1.5", "99999999999", ""]) expect((await elenco(60).sfoglia(p)).pagina).toBe(1);
  });

  it("un elenco vuoto ha una pagina vuota; 25 righe stanno in una pagina sola", async () => {
    expect(await elenco(0).sfoglia("4")).toEqual({ righe: [], totale: 0, pagina: 1, pagine: 1 });
    expect((await elenco(25).sfoglia()).pagine).toBe(1);
  });
});

describe("indirizzo e numeri", () => {
  it("tiene solo i parametri con un valore", () => {
    expect(indirizzo("/inventario", { tab: "giacenze", q: "", pagina: undefined })).toBe("/inventario?tab=giacenze");
    expect(indirizzo("/log", {})).toBe("/log");
    expect(indirizzo("/log", { q: "a&b c" })).toBe("/log?q=a%26b+c");
  });

  it("mostra la prima, l'ultima e le vicine, senza puntini al posto di una pagina sola", () => {
    expect(numeriPagina(1, 1)).toEqual([1]);
    expect(numeriPagina(1, 3)).toEqual([1, 2, 3]);
    expect(numeriPagina(6, 13)).toEqual([1, null, 5, 6, 7, null, 13]);
    expect(numeriPagina(3, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(numeriPagina(4, 13)).toEqual([1, 2, 3, 4, 5, null, 13]);
  });

  it("singolare e plurale", () => {
    expect(quanti(1, ["articolo", "articoli"])).toBe("1 articolo");
    expect(quanti(0, ["articolo", "articoli"])).toBe("0 articoli");
  });
});
