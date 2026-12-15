import { describe, expect, it } from "vitest";
import { type StatoBlocco, bloccoAttivo, dopoErrore, inattivo, sbloccabile } from "./accessi";

const t0 = new Date("2026-12-15T10:00:00Z");
const dopo = (minuti: number) => new Date(t0.getTime() + minuti * 60_000);

/** Applica n errori di fila a partire dallo stato dato, tutti nello stesso istante. */
function errori(n: number, ora: Date, s?: StatoBlocco) {
  let stato = s;
  let blocco = "libero";
  for (let i = 0; i < n; i++) ({ stato, blocco } = dopoErrore(stato, ora));
  return { stato: stato!, blocco };
}

describe("regole di blocco dell'accesso (#63)", () => {
  it("le prime 4 password sbagliate non bloccano", () => {
    const { stato, blocco } = errori(4, t0);
    expect(blocco).toBe("libero");
    expect(stato.tentativiFalliti).toBe(4);
    expect(bloccoAttivo(stato, t0)).toBe("libero");
  });

  it("alla 5ª l'account si ferma per 5 minuti", () => {
    const { stato, blocco } = errori(5, t0);
    expect(blocco).toBe("temporaneo");
    expect(stato.bloccatoFinoA).toEqual(dopo(5));
    expect(bloccoAttivo(stato, dopo(4.9))).toBe("temporaneo");
    expect(bloccoAttivo(stato, dopo(5))).toBe("libero");
  });

  it("un errore entro 15 minuti dalla fine del blocco lo rende permanente", () => {
    const { stato } = errori(5, t0);
    const r = dopoErrore(stato, dopo(5 + 14));
    expect(r.blocco).toBe("permanente");
    expect(bloccoAttivo(r.stato, dopo(60 * 24 * 30))).toBe("permanente");
  });

  it("dopo i 15 minuti si riparte da capo", () => {
    const { stato } = errori(5, t0);
    const r = dopoErrore(stato, dopo(5 + 15));
    expect(r).toEqual({ blocco: "libero", stato: { tentativiFalliti: 1, bloccatoFinoA: null, bloccatoPermanente: false } });
  });

  it("«Sblocca» solo con un blocco permanente e dopo la richiesta", () => {
    expect(sbloccabile({ bloccatoPermanente: true, sbloccoRichiestoIl: null })).toBe(false);
    expect(sbloccabile({ bloccatoPermanente: true, sbloccoRichiestoIl: t0 })).toBe(true);
    expect(sbloccabile({ bloccatoPermanente: false, sbloccoRichiestoIl: t0 })).toBe(false);
  });
});

describe("scadenza per inattività lato server (#63)", () => {
  const ora = dopo(0).getTime();
  it("senza attività registrata la sessione non vale", () => expect(inattivo(null, ora)).toBe(true));
  it("entro 20 minuti (più il minuto di margine) resta valida", () => expect(inattivo(ora - 20.9 * 60_000, ora)).toBe(false));
  it("oltre scade", () => expect(inattivo(ora - 21.1 * 60_000, ora)).toBe(true));
});
