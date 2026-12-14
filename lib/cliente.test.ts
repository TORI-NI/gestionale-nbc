import { describe, expect, it } from "vitest";
import { datiMancanti } from "./cliente";

const completo = { tipo: "Azienda" as const, telefono: "055 123", indirizzo: "Via Roma 1, Firenze", piva: "01234567897", codiceFiscale: "", sdi: "M5UXCR1" };

describe("anagrafica cliente completa (#39, #40)", () => {
  it("un'azienda con telefono, indirizzo, partita IVA e SDI/PEC è completa", () => {
    expect(datiMancanti(completo)).toEqual([]);
  });

  it("all'azienda servono partita IVA e codice SDI o PEC, il codice fiscale no", () => {
    expect(datiMancanti({ ...completo, piva: "", sdi: "  " })).toEqual(["Partita IVA", "Codice SDI o PEC"]);
  });

  it("al privato serve il codice fiscale, partita IVA e SDI no", () => {
    expect(datiMancanti({ ...completo, tipo: "Privato", piva: "", sdi: "" })).toEqual(["Codice fiscale"]);
    expect(datiMancanti({ ...completo, tipo: "Privato", piva: "", sdi: "", codiceFiscale: "RSSMRA80A01H501U" })).toEqual([]);
  });

  it("telefono e indirizzo servono sempre, anche se scritti solo con spazi", () => {
    expect(datiMancanti({ ...completo, telefono: " ", indirizzo: "" })).toEqual(["Telefono", "Indirizzo"]);
  });
});
