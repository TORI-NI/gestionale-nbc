import { describe, expect, it } from "vitest";
import { eanValido, normalizzaEan } from "./ean";

describe("codice a barre EAN (#24)", () => {
  it("accetta EAN-13 ed EAN-8 con la cifra di controllo giusta", () => {
    expect(eanValido("4006381333931")).toBe(true);
    expect(eanValido("8001234567890")).toBe(false);
    expect(eanValido("8001234567897")).toBe(true);
    expect(eanValido("73513537")).toBe(true);
  });

  it("rifiuta cifra di controllo sbagliata, lunghezze diverse e lettere", () => {
    expect(eanValido("4006381333932")).toBe(false);
    expect(eanValido("73513538")).toBe(false);
    expect(eanValido("123456789012")).toBe(false);
    expect(eanValido("40063813339A1")).toBe(false);
    expect(eanValido("")).toBe(false);
  });

  it("toglie spazi e trattini che alcuni lettori o persone aggiungono", () => {
    expect(normalizzaEan(" 400-6381 333931 ")).toBe("4006381333931");
  });
});
