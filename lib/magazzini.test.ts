import { describe, expect, it } from "vitest";
import { causaleIn, giacenzePerMagazzino, magazzinoDi, statoMagazzino } from "./magazzini";

describe("causale e magazzino", () => {
  it("il Centrale non ha codice, gli altri sì", () => {
    expect(causaleIn("CENTRALE", "Prelievo per OC-1")).toBe("Prelievo per OC-1");
    expect(causaleIn("NEG-FI", "Prelievo per OC-1")).toBe("[NEG-FI] Prelievo per OC-1");
  });

  it("riconosce il magazzino dalla causale; senza codice o con un codice sconosciuto è il Centrale", () => {
    expect(magazzinoDi("[NEG-FI] Trasferimento da CENTRALE")).toBe("NEG-FI");
    expect(magazzinoDi("Carico DDT fornitore F-1")).toBe("CENTRALE");
    expect(magazzinoDi("[XYZ] boh")).toBe("CENTRALE");
  });
});

describe("giacenzePerMagazzino", () => {
  it("i dati di oggi restano tutti nel Centrale", () => {
    const g = giacenzePerMagazzino(7, [{ delta: 7, causale: "Carico iniziale" }]);
    expect(g.get("CENTRALE")).toBe(7);
    expect(g.get("NEG-FI")).toBe(0);
  });

  it("un trasferimento sposta i pezzi senza cambiare il totale", () => {
    const g = giacenzePerMagazzino(7, [
      { delta: -3, causale: "Trasferimento a NEG-FI" },
      { delta: 3, causale: "[NEG-FI] Trasferimento da CENTRALE" },
      { delta: -1, causale: "[NEG-FI] Prelievo per OC-1" },
    ]);
    expect(g.get("NEG-FI")).toBe(2);
    expect(g.get("CENTRALE")).toBe(5);
  });
});

describe("statoMagazzino", () => {
  it("confronta i pezzi presenti con quelli che servono agli ordini", () => {
    expect(statoMagazzino(3, 0).stato).toBe("Disponibile");
    expect(statoMagazzino(3, 2).stato).toBe("Impegnato");
    expect(statoMagazzino(1, 2).stato).toBe("Mancante");
    expect(statoMagazzino(0, 0).stato).toBe("Esaurito");
  });
});
