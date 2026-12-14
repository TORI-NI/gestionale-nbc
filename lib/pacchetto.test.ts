import { describe, expect, it } from "vitest";
import { creaPacchetto, formatoPacchetto } from "./pacchetto";

const dati = {
  periodo: "2026-12",
  azienda: "GestionaleToriniDemo",
  assenze: [
    { dipendente: "L. Marini", tipo: "Ferie", dal: "2026-12-22", al: "2026-12-24" },
    { dipendente: "=HYPERLINK(\"x\")", tipo: "Permesso", dal: "2026-12-05", al: "2026-12-05" },
  ],
  bolle: [{ numero: "DDT-2026-041", data: "2026-12-03", cliente: "Alfa \"Impianti\"; Srl" }],
};

describe("formatoPacchetto", () => {
  it("accetta solo csv, altrimenti json", () => {
    expect(formatoPacchetto("csv")).toBe("csv");
    expect(formatoPacchetto("json")).toBe("json");
    expect(formatoPacchetto("xlsx")).toBe("json");
    expect(formatoPacchetto(null)).toBe("json");
  });
});

describe("creaPacchetto", () => {
  it("il JSON contiene permessi, ferie e DDT del mese", () => {
    const p = creaPacchetto("json", dati);
    expect(p.nomeFile).toBe("pacchetto-2026-12.json");
    expect(p.tipo).toBe("application/json; charset=utf-8");
    const j = JSON.parse(p.corpo);
    expect(j.periodo).toBe("Dicembre 2026");
    expect(j.azienda).toBe("GestionaleToriniDemo");
    expect(j.permessi_e_ferie_approvati).toHaveLength(2);
    expect(j.ddt_emessi).toEqual([{ numero: "DDT-2026-041", data: "2026-12-03", cliente: 'Alfa "Impianti"; Srl' }]);
  });

  it("il CSV contiene gli stessi dati del JSON, divisi per sezione", () => {
    const p = creaPacchetto("csv", dati);
    expect(p.nomeFile).toBe("pacchetto-2026-12.csv");
    expect(p.tipo).toBe("text/csv; charset=utf-8");
    expect(p.corpo.startsWith("﻿")).toBe(true);
    const righe = p.corpo.slice(1).split("\r\n");
    expect(righe[0]).toBe('"Sezione";"Dipendente o cliente";"Tipo o numero DDT";"Dal o data";"Al"');
    expect(righe).toHaveLength(1 + dati.assenze.length + dati.bolle.length);
    expect(righe[1]).toBe('"Permessi e ferie";"L. Marini";"Ferie";"2026-12-22";"2026-12-24"');
    expect(righe[3]).toBe('"DDT emessi";"Alfa ""Impianti""; Srl";"DDT-2026-041";"2026-12-03";""');
  });

  it("nel CSV un testo che sembra una formula non viene eseguito da Excel", () => {
    const riga = creaPacchetto("csv", dati).corpo.split("\r\n")[2];
    expect(riga).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it("regge un mese senza dati", () => {
    const vuoto = { ...dati, assenze: [], bolle: [] };
    expect(creaPacchetto("csv", vuoto).corpo.split("\r\n")).toHaveLength(1);
    expect(JSON.parse(creaPacchetto("json", vuoto).corpo).ddt_emessi).toEqual([]);
  });
});
