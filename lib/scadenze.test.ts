import { describe, expect, it } from "vitest";
import { statoScadenza, testoAvviso } from "./scadenze";

const OGGI = "2026-12-14";
const pv = (campi: Partial<Parameters<typeof statoScadenza>[0]> = {}) => ({ stato: "Inviato" as const, scadenza: "2026-12-20", promemoriaGiorni: 3, ...campi });

describe("scadenze e alert dei preventivi (#37)", () => {
  it("prima della finestra di promemoria l'alert è solo programmato", () => {
    expect(statoScadenza(pv(), OGGI)).toEqual({ stato: "Programmato", tipo: "Follow-up cliente", giorni: 6 });
  });

  it("entro i giorni di promemoria è «In scadenza», anche il giorno stesso", () => {
    expect(statoScadenza(pv({ scadenza: "2026-12-17" }), OGGI).stato).toBe("In scadenza");
    expect(statoScadenza(pv({ scadenza: OGGI }), OGGI)).toMatchObject({ stato: "In scadenza", giorni: 0 });
  });

  it("i giorni di promemoria sono configurabili per ogni preventivo", () => {
    expect(statoScadenza(pv({ promemoriaGiorni: 7 }), OGGI).stato).toBe("In scadenza");
    expect(statoScadenza(pv({ scadenza: "2026-12-15", promemoriaGiorni: 0 }), OGGI).stato).toBe("Programmato");
  });

  it("dopo la data è «Scaduto», con i giorni di ritardo", () => {
    expect(statoScadenza(pv({ scadenza: "2026-12-10" }), OGGI)).toMatchObject({ stato: "Scaduto", giorni: -4 });
  });

  it("il tipo segue lo stato del preventivo: da emettere finché non è inviato", () => {
    for (const stato of ["Bozza", "In approvazione CEO", "Approvato", "Rifiutato"] as const) expect(statoScadenza(pv({ stato }), OGGI).tipo).toBe("Da emettere");
  });

  it("si chiude quando il preventivo è accettato o non ha scadenza", () => {
    expect(statoScadenza(pv({ stato: "Accettato", scadenza: "2026-12-01" }), OGGI)).toEqual({ stato: "Chiuso", tipo: "Follow-up cliente", giorni: null });
    expect(statoScadenza(pv({ scadenza: null }), OGGI).stato).toBe("Chiuso");
  });

  it("il testo della notifica dice cosa fare e quando", () => {
    expect(testoAvviso("PV-2026-001", statoScadenza(pv({ scadenza: "2026-12-16" }), OGGI))).toBe("Preventivo PV-2026-001 in scadenza tra 2 giorni (follow-up cliente)");
    expect(testoAvviso("PV-2026-001", statoScadenza(pv({ scadenza: OGGI, stato: "Bozza" }), OGGI))).toBe("Preventivo PV-2026-001 in scadenza oggi (da emettere)");
    expect(testoAvviso("PV-2026-001", statoScadenza(pv({ scadenza: "2026-12-13" }), OGGI))).toBe("Preventivo PV-2026-001 scaduto da 1 giorno (follow-up cliente)");
  });
});
