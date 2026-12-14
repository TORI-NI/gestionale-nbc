import { describe, expect, it } from "vitest";
import { differenzeInventario } from "./inventario";

const ARTICOLI = [
  { codice: "RAM-32", nome: "Kit RAM DDR5", qty: 8 },
  { codice: "GPU", nome: "RTX 4070", qty: 2 },
  { codice: "SSD", nome: "SSD 2 TB", qty: 5 },
];

describe("differenze dell'inventario fisico (#27)", () => {
  it("riporta solo gli articoli contati con una quantità diversa dal sistema", () => {
    const r = differenzeInventario(ARTICOLI, { "RAM-32": "7", GPU: "2", SSD: "9" });
    expect(r.differenze).toEqual([
      { codice: "RAM-32", nome: "Kit RAM DDR5", sistema: 8, contati: 7, delta: -1 },
      { codice: "SSD", nome: "SSD 2 TB", sistema: 5, contati: 9, delta: 4 },
    ]);
    expect(r.contati).toBe(3);
    expect(r.nonContati).toBe(0);
    expect(r.errori).toEqual([]);
  });

  it("i campi vuoti sono articoli non contati e restano invariati", () => {
    const r = differenzeInventario(ARTICOLI, { GPU: "0", SSD: " " });
    expect(r.differenze).toEqual([{ codice: "GPU", nome: "RTX 4070", sistema: 2, contati: 0, delta: -2 }]);
    expect(r.contati).toBe(1);
    expect(r.nonContati).toBe(2);
  });

  it("segnala quantità negative, decimali o non numeriche", () => {
    const r = differenzeInventario(ARTICOLI, { "RAM-32": "-1", GPU: "1.5", SSD: "abc" });
    expect(r.errori).toEqual(["Kit RAM DDR5", "RTX 4070", "SSD 2 TB"]);
    expect(r.differenze).toEqual([]);
  });
});
