import { describe, expect, it } from "vitest";
import { FASI, faseDopoPreventivo, transizioneTrattativaConsentita } from "./dominio";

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

describe("fase della trattativa dopo il suo preventivo", () => {
  it("l'invio porta avanti a «Preventivo inviato», mai indietro", () => {
    expect(faseDopoPreventivo("contatto", "inviato")).toBe("preventivo");
    expect(faseDopoPreventivo("valutazione", "inviato")).toBe("preventivo");
    expect(faseDopoPreventivo("preventivo", "inviato")).toBeNull();
  });
  it("l'accettazione chiude la trattativa come vinta", () => {
    for (const da of ["contatto", "valutazione", "preventivo"]) expect(faseDopoPreventivo(da, "accettato")).toBe("vinta");
  });
  it("non tocca le trattative già concluse", () => {
    for (const da of ["vinta", "persa"]) {
      expect(faseDopoPreventivo(da, "inviato")).toBeNull();
      expect(faseDopoPreventivo(da, "accettato")).toBeNull();
    }
  });
});
