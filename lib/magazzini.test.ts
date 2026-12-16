import { describe, expect, it } from "vitest";
import type { CodiceMagazzino } from "./dominio";
import { causaleIn, giacenzePerMagazzino, magazzinoDi, statoMagazzino, trasferimentoProposto } from "./magazzini";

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

describe("trasferimento proposto", () => {
  const dove = (centrale: number, firenze: number, prato: number) => new Map<CodiceMagazzino, number>([["CENTRALE", centrale], ["NEG-FI", firenze], ["NEG-PO", prato]]);

  it("se qui mancano pezzi li porta da chi ne ha di più, quanti ne può dare", () => {
    expect(trasferimentoProposto(dove(2, 1, 9), "NEG-FI", 3)).toEqual({ da: "NEG-PO", a: "NEG-FI", qty: 3 });
    expect(trasferimentoProposto(dove(2, 1, 0), "NEG-FI", 3)).toEqual({ da: "CENTRALE", a: "NEG-FI", qty: 2 });
  });

  it("se qui non c'è niente porta un pezzo; se ce ne sono, li manda fuori", () => {
    expect(trasferimentoProposto(dove(5, 0, 0), "NEG-FI", 0)).toEqual({ da: "CENTRALE", a: "NEG-FI", qty: 1 });
    expect(trasferimentoProposto(dove(5, 2, 0), "NEG-FI", 0)).toEqual({ da: "NEG-FI", a: "CENTRALE", qty: 1 });
    expect(trasferimentoProposto(dove(5, 2, 0), "CENTRALE", 0)).toEqual({ da: "CENTRALE", a: "NEG-FI", qty: 1 });
  });

  it("se nessuno ha pezzi da dare non propone niente, e non svuota un magazzino a cui mancano", () => {
    expect(trasferimentoProposto(dove(0, 0, 0), "CENTRALE", 2)).toBeNull();
    expect(trasferimentoProposto(dove(1, 0, 0), "CENTRALE", 4)).toBeNull();
  });
});
