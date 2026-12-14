import { describe, expect, it } from "vitest";
import { FASI, transizioneTrattativaConsentita } from "./dominio";

describe("transizioni trattative", () => {
  it("blocca ogni cambio di fase delle trattative concluse", () => {
    for (const da of ["vinta", "persa"]) {
      for (const { id } of FASI) {
        expect(transizioneTrattativaConsentita(da, id)).toBe(da === id);
      }
    }
  });
  it("mantiene le transizioni delle trattative aperte", () => {
    for (const da of ["contatto", "valutazione", "preventivo"]) {
      for (const { id } of FASI) {
        expect(transizioneTrattativaConsentita(da, id)).toBe(true);
      }
    }
  });
  it("rifiuta fasi sconosciute", () => {
    expect(transizioneTrattativaConsentita("ignota", "vinta")).toBe(false);
    expect(transizioneTrattativaConsentita("contatto", "ignota")).toBe(false);
  });
});
