import { describe, expect, it } from "vitest";
import { FRASI_LOG } from "@/test/frasi-log";
import { tipoAttivita } from "./log";

describe("tipo e colore delle attività del log", () => {
  it.each(FRASI_LOG)("%s → %s", (azione, tipo) => {
    expect(tipoAttivita(azione).tipo).toBe(tipo);
  });

  it("il colore dice com'è andata", () => {
    expect(tipoAttivita("Eliminazione approvata: Cliente CL-1")).toMatchObject({ colore: "red" });
    expect(tipoAttivita("Preventivo PV-1 archiviato")).toMatchObject({ colore: "amb" });
    expect(tipoAttivita("Lettura confermata")).toEqual({ tipo: "Altro", colore: "gry" });
  });
});
