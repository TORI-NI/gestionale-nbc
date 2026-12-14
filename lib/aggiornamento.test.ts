import { describe, expect, it } from "vitest";
import { puoAggiornare } from "./aggiornamento";

const calma = { visibile: true, finestraAperta: false, staScrivendo: false };

describe("aggiornamento automatico della pagina (#3)", () => {
  it("aggiorna quando la scheda è in primo piano e nessuno sta facendo nulla", () => {
    expect(puoAggiornare(calma)).toBe(true);
  });

  it("non aggiorna una scheda nascosta: lo farà quando torna in primo piano", () => {
    expect(puoAggiornare({ ...calma, visibile: false })).toBe(false);
  });

  it("non disturba chi ha una finestra aperta o sta scrivendo in un campo", () => {
    expect(puoAggiornare({ ...calma, finestraAperta: true })).toBe(false);
    expect(puoAggiornare({ ...calma, staScrivendo: true })).toBe(false);
  });
});
