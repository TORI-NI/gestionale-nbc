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
  preventivi: [{ codice: "PV-2026-030", data: "2026-12-02", cliente: "Alfa Srl", pivaOCf: "01234567897", sdi: "M5UXCR1", imponibile: 1000, iva: 220, totale: 1220 }],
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
  it("il JSON contiene preventivi accettati, permessi, ferie e DDT del mese", () => {
    const p = creaPacchetto("json", dati);
    expect(p.nomeFile).toBe("pacchetto-2026-12.json");
    expect(p.tipo).toBe("application/json; charset=utf-8");
    const j = JSON.parse(p.corpo);
    expect(j.periodo).toBe("Dicembre 2026");
    expect(j.azienda).toBe("GestionaleToriniDemo");
    expect(j.preventivi_accettati).toEqual([
      { codice: "PV-2026-030", data: "2026-12-02", cliente: "Alfa Srl", piva_o_cf: "01234567897", sdi: "M5UXCR1", imponibile: 1000, iva: 220, totale: 1220 },
    ]);
    expect(j.permessi_e_ferie_approvati).toHaveLength(2);
    expect(j.ddt_emessi).toEqual([{ numero: "DDT-2026-041", data: "2026-12-03", cliente: 'Alfa "Impianti"; Srl' }]);
  });

  it("il CSV contiene gli stessi dati del JSON, divisi per sezione", () => {
    const p = creaPacchetto("csv", dati);
    expect(p.nomeFile).toBe("pacchetto-2026-12.csv");
    expect(p.tipo).toBe("text/csv; charset=utf-8");
    expect(p.corpo.startsWith("﻿")).toBe(true);
    const righe = p.corpo.slice(1).split("\r\n");
    expect(righe[0]).toBe('"Sezione";"Dipendente o cliente";"Tipo o numero";"Dal o data";"Al";"P.IVA o CF";"SDI o PEC";"Imponibile";"IVA";"Totale"');
    expect(righe).toHaveLength(1 + dati.preventivi.length + dati.assenze.length + dati.bolle.length);
    expect(righe[1]).toBe('"Preventivi accettati";"Alfa Srl";"PV-2026-030";"2026-12-02";"";"01234567897";"M5UXCR1";"1000,00";"220,00";"1220,00"');
    expect(righe[2]).toBe('"Permessi e ferie";"L. Marini";"Ferie";"2026-12-22";"2026-12-24";"";"";"";"";""');
    expect(righe[4]).toBe('"DDT emessi";"Alfa ""Impianti""; Srl";"DDT-2026-041";"2026-12-03";"";"";"";"";"";""');
  });

  it("nel CSV un testo che sembra una formula non viene eseguito da Excel", () => {
    const riga = creaPacchetto("csv", dati).corpo.split("\r\n")[3];
    expect(riga).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it("regge un mese senza dati", () => {
    const vuoto = { ...dati, assenze: [], bolle: [], preventivi: [] };
    expect(creaPacchetto("csv", vuoto).corpo.split("\r\n")).toHaveLength(1);
    expect(JSON.parse(creaPacchetto("json", vuoto).corpo).ddt_emessi).toEqual([]);
  });
});
