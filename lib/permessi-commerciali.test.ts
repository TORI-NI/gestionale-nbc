import { describe, expect, it } from "vitest";
import { puoModificareAnagrafica, puoModificareDatiFiscali, puoModificarePreventivo, regolaScadenza, scaduto, serveApprovazioneFiscale } from "./permessi-commerciali";

describe("preventivi (#61)", () => {
  it("il CEO modifica tutti i preventivi, il commerciale solo i suoi", () => {
    expect(puoModificarePreventivo("ceo", 1, 2)).toBe(true);
    expect(puoModificarePreventivo("comm", 1, 1)).toBe(true);
    expect(puoModificarePreventivo("comm", 1, 2)).toBe(false);
    expect(puoModificarePreventivo("amm", 1, 1)).toBe(false);
  });
});

describe("clienti (#61)", () => {
  it("anagrafica: commerciale di riferimento, Amministrazione e CEO", () => {
    expect(puoModificareAnagrafica("comm", 1, 1)).toBe(true);
    expect(puoModificareAnagrafica("comm", 1, 2)).toBe(false);
    expect(puoModificareAnagrafica("amm", 1, 2)).toBe(true);
    expect(puoModificareAnagrafica("ceo", 1, 2)).toBe(true);
    expect(puoModificareAnagrafica("tec", 1, 1)).toBe(false);
  });
  it("dati fiscali dopo la creazione: solo Amministrazione e CEO", () => {
    expect(puoModificareDatiFiscali("amm")).toBe(true);
    expect(puoModificareDatiFiscali("ceo")).toBe(true);
    expect(puoModificareDatiFiscali("comm")).toBe(false);
  });
  it("il CEO approva solo partita IVA o codice fiscale di un cliente con ordini", () => {
    expect(serveApprovazioneFiscale("amm", "piva", true)).toBe(true);
    expect(serveApprovazioneFiscale("amm", "codiceFiscale", true)).toBe(true);
    expect(serveApprovazioneFiscale("amm", "sdi", true)).toBe(false);
    expect(serveApprovazioneFiscale("amm", "piva", false)).toBe(false);
    expect(serveApprovazioneFiscale("ceo", "piva", true)).toBe(false);
  });
});

describe("scadenza dei preventivi (#61)", () => {
  const base = { ruolo: "comm" as const, utenteId: 1, responsabileId: 1, creatoIl: "2026-12-01", scadenzaAttuale: "2026-12-16", oggi: "2026-12-15" };
  it("il responsabile proroga fino a 30 giorni dalla data del preventivo", () => {
    expect(regolaScadenza({ ...base, nuovaScadenza: "2026-12-21" })).toBe("consentita");
    expect(regolaScadenza({ ...base, nuovaScadenza: "2026-12-31" })).toBe("consentita");
  });
  it("oltre 30 giorni serve il CEO", () => {
    expect(regolaScadenza({ ...base, nuovaScadenza: "2027-01-01" })).toBe("serve il CEO");
  });
  it("un preventivo scaduto si proroga solo con il CEO, anche entro i 30 giorni", () => {
    expect(regolaScadenza({ ...base, scadenzaAttuale: "2026-12-14", nuovaScadenza: "2026-12-20" })).toBe("serve il CEO");
  });
  it("cambiare solo preavviso, priorità o note non tocca la data", () => {
    expect(regolaScadenza({ ...base, scadenzaAttuale: "2026-12-14", nuovaScadenza: "2026-12-14" })).toBe("consentita");
  });
  it("il CEO cambia la data direttamente, un altro commerciale no", () => {
    expect(regolaScadenza({ ...base, ruolo: "ceo", utenteId: 9, scadenzaAttuale: "2026-12-14", nuovaScadenza: "2027-03-01" })).toBe("consentita");
    expect(regolaScadenza({ ...base, utenteId: 2, nuovaScadenza: "2026-12-20" })).toBe("non autorizzato");
  });
  it("scaduto: la scadenza è prima di oggi", () => {
    expect(scaduto("2026-12-14", "2026-12-15")).toBe(true);
    expect(scaduto("2026-12-15", "2026-12-15")).toBe(false);
    expect(scaduto(null, "2026-12-15")).toBe(false);
  });
});
