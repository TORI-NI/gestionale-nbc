import { describe, expect, it } from "vitest";
import { type PreventivoAnalisi, analizzaVendite, statoCommerciale, valutaClienti } from "./analisi";

const prev = (codice: string, cliente: string, stato: string, data: string, prezzo: number, costo: number, responsabile = "Marco", giorniDecisione: number | null = null): PreventivoAnalisi => ({
  codice,
  stato,
  data,
  cliente: { codice: cliente, nome: `Cliente ${cliente}` },
  responsabile,
  righe: [{ prezzo, costo, qty: 1, sconto: 0 }],
  giorniDecisione,
});

const elenco = [
  prev("P1", "C1", "Accettato", "2026-11-10", 1000, 600),
  prev("P2", "C1", "Accettato", "2026-12-01", 2000, 1200, "Sara"),
  prev("P3", "C2", "Non accettato", "2026-12-02", 500, 300),
  prev("P4", "C2", "Accettato", "2025-01-15", 400, 360),
  prev("P5", "C3", "Bozza", "2026-12-05", 800, 500),
];

describe("analisi vendite", () => {
  it("calcola venduto, margine in euro e conversione sui chiusi", () => {
    const { totale } = analizzaVendite(elenco);
    expect(totale.venduto).toBe(3400);
    expect(totale.margine).toBe(1240);
    expect(totale.accettati).toBe(3);
    expect(totale.conversione).toBe(75);
    expect(totale.aperti).toBe(1);
    expect(totale.inTrattativa).toBe(800);
    expect(totale.valoreMedio).toBeCloseTo(1133.33, 2);
  });
  it("raggruppa per mese in ordine e per commerciale dal più forte", () => {
    const { perMese, perCommerciale } = analizzaVendite(elenco);
    expect(perMese.map((m) => m.chiave)).toEqual(["2025-01", "2026-11", "2026-12"]);
    expect(perCommerciale[0].chiave).toBe("Sara");
  });
  it("un preventivo respinto dal CEO resta aperto e non abbassa la conversione", () => {
    const { totale } = analizzaVendite([...elenco, prev("P6", "C3", "Rifiutato", "2026-12-06", 200, 100)]);
    expect(totale.conversione).toBe(75);
    expect(totale.aperti).toBe(2);
    expect(totale.inTrattativa).toBe(1000);
  });
  it("senza preventivi non divide per zero", () => {
    expect(analizzaVendite([]).totale).toMatchObject({ venduto: 0, conversione: 0, marginePercento: 0, valoreMedio: 0 });
  });
});

describe("valutazione clienti", () => {
  const valutati = valutaClienti(elenco, "2026-12-16");
  it("mette prima il cliente che compra di più, spesso e di recente", () => {
    expect(valutati[0]).toMatchObject({ codice: "C1", classe: "A", ultimoAcquisto: "2026-12-01" });
  });
  it("abbassa chi compra poco, con poco margine e da tempo", () => {
    const c2 = valutati.find((c) => c.codice === "C2");
    expect(c2?.classe).toBe("C");
  });
  it("chi ha solo preventivi aperti è classe D con punteggio zero", () => {
    expect(valutati.find((c) => c.codice === "C3")).toMatchObject({ classe: "D", punteggio: 0, ultimoAcquisto: "" });
  });
});

describe("tempo di decisione e stato commerciale (#109)", () => {
  const due = (giorni: number) => [prev("V1", "V", "Accettato", "2026-12-01", 1000, 600, "Marco", giorni), prev("R1", "R", "Accettato", "2026-12-01", 1000, 600, "Marco", 3)];
  const di = (giorni: number) => valutaClienti(due(giorni), "2026-12-16").find((c) => c.codice === "V")!;

  it("chi decide in fretta prende tutti i 15 punti, chi ci mette 45 giorni o più nessuno", () => {
    expect(di(3).punteggio - di(45).punteggio).toBe(15);
    expect(di(26).punteggio).toBe(di(45).punteggio + 8);
    expect(di(3).giorniDecisione).toBe(3);
  });

  it("legge lo stato con colore e percentuale", () => {
    expect(statoCommerciale(di(3))).toEqual({ testo: "Ottimo", colore: "grn", punteggio: di(3).punteggio });
    const [aperto] = valutaClienti([prev("B1", "N", "Bozza", "2026-12-01", 100, 50)], "2026-12-16");
    expect(statoCommerciale(aperto).testo).toBe("Nuovo");
    expect(statoCommerciale(undefined).testo).toBe("Nuovo");
    const no = (n: number) => valutaClienti(Array.from({ length: n }, (_, i) => prev(`N${i}`, "X", "Non accettato", "2026-12-01", 100, 50)), "2026-12-16")[0];
    expect(statoCommerciale(no(2)).testo).toBe("Da convincere");
    expect(statoCommerciale(no(3))).toMatchObject({ testo: "Cattivo", colore: "red" });
  });
});
