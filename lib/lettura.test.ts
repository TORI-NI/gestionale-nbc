import { describe, expect, it } from "vitest";
import { LETTURA_VUOTA, codiceLetto, nuovaLettura, trovaVoce } from "./lettura";

describe("codice letto dalla fotocamera (#101)", () => {
  it("accetta EAN-13 ed EAN-8 validi, anche con spazi", () => {
    expect(codiceLetto("4006381333931")).toBe("4006381333931");
    expect(codiceLetto(" 4006381 333931 ")).toBe("4006381333931");
    expect(codiceLetto("73513537")).toBe("73513537");
  });

  it("trasforma un UPC-A di 12 cifre in EAN-13", () => {
    expect(codiceLetto("036000291452")).toBe("0036000291452");
  });

  it("scarta letture sbagliate: cifra di controllo errata, lunghezze strane, vuoto", () => {
    expect(codiceLetto("4006381333932")).toBeNull();
    expect(codiceLetto("12345")).toBeNull();
    expect(codiceLetto("")).toBeNull();
    expect(codiceLetto("   ")).toBeNull();
  });

  it("accetta un codice articolo interno senza cambiarlo", () => {
    expect(codiceLetto("MON-32U")).toBe("MON-32U");
    expect(codiceLetto(" GPU-4070S ")).toBe("GPU-4070S");
  });

  it("scarta testo che non è un codice", () => {
    expect(codiceLetto("https://esempio.it/pagina?x=1")).toBeNull();
    expect(codiceLetto("ciao mondo")).toBeNull();
  });
});

describe("conferma della lettura (#101)", () => {
  it("conferma solo quando lo stesso codice arriva due volte di fila", () => {
    const uno = nuovaLettura(LETTURA_VUOTA, "4006381333931");
    expect(uno.confermato).toBe(false);
    const due = nuovaLettura(uno.stato, "4006381333931");
    expect(due.confermato).toBe(true);
  });

  it("un codice diverso fa ripartire il conteggio", () => {
    const uno = nuovaLettura(LETTURA_VUOTA, "4006381333931");
    const altro = nuovaLettura(uno.stato, "73513537");
    expect(altro.confermato).toBe(false);
    expect(altro.stato).toEqual({ ultimo: "73513537", volte: 1 });
  });
});

describe("trova la voce dal codice letto (#101)", () => {
  const voci = [
    { codice: "GPU-4070S", ean: "4006381333931" },
    { codice: "RAM-32", ean: null },
  ];

  it("trova per EAN", () => {
    expect(trovaVoce(voci, "4006381333931")?.codice).toBe("GPU-4070S");
  });

  it("trova per codice interno, maiuscole o minuscole", () => {
    expect(trovaVoce(voci, "ram-32")?.codice).toBe("RAM-32");
  });

  it("non trova un codice che non c'è", () => {
    expect(trovaVoce(voci, "73513537")).toBeUndefined();
  });
});
