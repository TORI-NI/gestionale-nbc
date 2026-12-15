import { describe, expect, it } from "vitest";
import { completezza, datiMancanti, statoCliente } from "./cliente";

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

describe("stato del cliente (#64)", () => {
  const cliente = { ...completo, nome: "Prova Srl", email: "p@esempio.it", disattivatoIl: null };

  it("con tutti i dati obbligatori è «Attivo», se ne manca uno è «Da completare»", () => {
    expect(statoCliente(cliente)).toBe("Attivo");
    expect(statoCliente({ ...cliente, sdi: "" })).toBe("Da completare");
  });

  it("un cliente disattivato resta «Disattivato» anche se i dati sono incompleti", () => {
    expect(statoCliente({ ...cliente, disattivatoIl: new Date() })).toBe("Disattivato");
    expect(statoCliente({ ...cliente, sdi: "", disattivatoIl: new Date() })).toBe("Disattivato");
  });

  it("la completezza conta i dati obbligatori presenti", () => {
    expect(completezza(cliente)).toBe(100);
    // azienda: nome, email, telefono, indirizzo, partita IVA, SDI → ne mancano 3 su 6
    expect(completezza({ ...cliente, indirizzo: "", piva: "", sdi: "" })).toBe(50);
    // privato: nome, email, telefono, indirizzo, codice fiscale → ne manca 1 su 5
    expect(completezza({ ...cliente, tipo: "Privato", piva: "", sdi: "" })).toBe(80);
  });
});
