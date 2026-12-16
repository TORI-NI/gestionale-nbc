import { describe, expect, it } from "vitest";
import { ALTRO_MOTIVO, MOTIVI_ARCHIVIO, RUOLI, TIPI_SCHEDA, type TipoScheda } from "./dominio";
import { decideEliminazioni, puoArchiviare, puoGestireEvento } from "./permessi-archivio";

const IO = 7;
const ALTRO = 8;

/** Ruoli che possono gestire una scheda di cui sono (o non sono) responsabili. */
const chi = (tipo: TipoScheda, responsabileId: number | null) => RUOLI.filter((r) => puoArchiviare(tipo, r, IO, responsabileId));

describe("chi può archiviare e chiedere di eliminare", () => {
  it("una scheda affidata a me", () => {
    expect(chi("Cliente", IO)).toEqual(["ceo", "comm", "amm"]);
    expect(chi("Trattativa", IO)).toEqual(["ceo", "comm"]);
    expect(chi("Preventivo", IO)).toEqual(["ceo", "comm"]);
    expect(chi("Evento", IO)).toEqual(["ceo", "comm", "mag", "tec", "amm"]);
  });

  it("una scheda affidata a un'altra persona", () => {
    expect(chi("Cliente", ALTRO)).toEqual(["ceo", "amm"]);
    expect(chi("Trattativa", ALTRO)).toEqual(["ceo"]);
    expect(chi("Preventivo", ALTRO)).toEqual(["ceo"]);
    expect(chi("Evento", ALTRO)).toEqual(["ceo"]);
  });

  it("gli eventi amministrativi li gestisce anche l'Amministrazione (#87)", () => {
    const di = (tipo: string) => RUOLI.filter((r) => puoGestireEvento(r, IO, { staffId: ALTRO, tipo }));
    expect(di("Amministrazione")).toEqual(["ceo", "amm"]);
    expect(di("Consegna")).toEqual(["ceo"]);
  });

  it("gli articoli dipendono solo dal ruolo", () => {
    expect(chi("Articolo", null)).toEqual(["ceo", "mag"]);
  });

  it("il CEO può sempre, ed è l'unico che decide le eliminazioni", () => {
    for (const tipo of TIPI_SCHEDA) expect(puoArchiviare(tipo, "ceo", IO, null)).toBe(true);
    expect(RUOLI.filter(decideEliminazioni)).toEqual(["ceo"]);
  });
});

describe("motivi di archiviazione", () => {
  it("ogni tipo di scheda ha i suoi motivi, senza ripetizioni e con «Altro» in fondo", () => {
    for (const tipo of TIPI_SCHEDA) {
      const motivi = MOTIVI_ARCHIVIO[tipo];
      expect(motivi.length).toBeGreaterThan(2);
      expect(new Set(motivi).size).toBe(motivi.length);
      expect(motivi.at(-1)).toBe(ALTRO_MOTIVO);
    }
  });
});
