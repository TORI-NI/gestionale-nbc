import { describe, expect, it } from "vitest";
import { RUOLI } from "./dominio";
import { puoModificareTrattativa } from "./permessi-trattative";

describe("permessi sulle trattative", () => {
  it("consente al CEO di modificare tutte le trattative", () => {
    expect(puoModificareTrattativa("ceo", 1, 1)).toBe(true);
    expect(puoModificareTrattativa("ceo", 1, 2)).toBe(true);
  });
  it("consente al commerciale di modificare solo le proprie trattative", () => {
    expect(puoModificareTrattativa("comm", 1, 1)).toBe(true);
    expect(puoModificareTrattativa("comm", 1, 2)).toBe(false);
  });
  it("nega la modifica agli altri ruoli anche se assegnatari", () => {
    for (const ruolo of RUOLI.filter(r => r !== "ceo" && r !== "comm")) {
      expect(puoModificareTrattativa(ruolo, 1, 1)).toBe(false);
      expect(puoModificareTrattativa(ruolo, 1, 2)).toBe(false);
    }
  });
});
