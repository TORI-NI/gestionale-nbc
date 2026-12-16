import { describe, expect, it } from "vitest";
import { RUOLI } from "./dominio";
import { chiaveVisita, passiVisita } from "./visita";

describe("visita guidata", () => {
  it.each(RUOLI)("il ruolo %s ha una visita con inizio, passi propri e fine", (ruolo) => {
    const passi = passiVisita(ruolo);
    expect(passi[0].titolo).toBe("Benvenuto nel gestionale");
    expect(passi.at(-1)?.titolo).toBe("Notifiche e cronologia");
    expect(passi.length).toBeGreaterThanOrEqual(5);
  });
  it("ricorda la visita per persona", () => {
    expect(chiaveVisita(7)).not.toBe(chiaveVisita(8));
  });
});
