import { describe, expect, it } from "vitest";
import { cfValido, normalizzaCf, normalizzaPiva, pivaValida } from "./fiscale";

describe("partita IVA", () => {
  it("toglie spazi, punti e prefisso IT", () => {
    expect(normalizzaPiva(" it 012.345.678-97 ")).toBe("01234567897");
    expect(normalizzaPiva("IT01234567897")).toBe("01234567897");
  });

  it("accetta solo 11 cifre con la cifra di controllo giusta", () => {
    expect(pivaValida("01234567897")).toBe(true);
    expect(pivaValida("01234567890")).toBe(false); // cifra di controllo sbagliata
    expect(pivaValida("12345")).toBe(false);
    expect(pivaValida("ABCDEFGHIJK")).toBe(false);
    expect(pivaValida("00000000000")).toBe(false);
  });
});

describe("codice fiscale", () => {
  it("scrive in maiuscolo senza spazi", () => {
    expect(normalizzaCf(" rssmra 80a01 h501u ")).toBe("RSSMRA80A01H501U");
  });

  it("persona: 16 caratteri con il carattere di controllo giusto, anche omocodico", () => {
    expect(cfValido("RSSMRA80A01H501U")).toBe(true);
    expect(cfValido("RSSMRA80A01H501A")).toBe(false);
    expect(cfValido("RSSMRA80Z01H501U")).toBe(false); // Z non è un mese
    expect(cfValido("RSSMRA80A01H5LMX")).toBe(true); // omocodico di RSSMRA80A01H501U
    expect(cfValido("RSSMRA80A01")).toBe(false);
  });

  it("azienda: 11 cifre con le regole della partita IVA", () => {
    expect(cfValido("01234567897")).toBe(true);
    expect(cfValido("01234567890")).toBe(false);
  });
});
