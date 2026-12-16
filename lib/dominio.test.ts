import { describe, expect, it } from "vitest";
import { disponibilita, passoAcquisto, puoVedere, subtotale, totali } from "./dominio";

const riga = (prezzo: number, costo: number, qty: number, sconto: number) => ({ prezzo, costo, qty, sconto });

describe("totali", () => {
  it("applica sconto, IVA e margine", () => {
    const t = totali([riga(100, 60, 2, 10), riga(50, 50, 1, 0)]);
    expect(t.netto).toBe(230);
    expect(t.iva).toBeCloseTo(50.6);
    expect(t.totale).toBeCloseTo(280.6);
    expect(t.margine).toBeCloseTo((60 / 230) * 100);
    expect(t.scontoMassimo).toBe(10);
  });
  it("le righe arrotondate sommano al totale mostrato", () => {
    const righe = [riga(33.33, 10, 1, 7.5), riga(19.99, 10, 3, 2.5), riga(0.05, 0, 1, 50)];
    const somma = righe.reduce((s, r) => s + Math.round(subtotale(r) * 100), 0) / 100;
    expect(totali(righe).netto).toBeCloseTo(somma, 10);
  });
  it("regge un preventivo vuoto", () => {
    expect(totali([])).toMatchObject({ netto: 0, iva: 0, totale: 0, margine: 0, scontoMassimo: 0 });
  });
});

describe("puoVedere", () => {
  it("segue la sezione anche nelle sottopagine", () => {
    expect(puoVedere("mag", "/clienti/CL-00101")).toBe(false);
    expect(puoVedere("comm", "/clienti/CL-00101")).toBe(true);
    expect(puoVedere("tec", "/hr?tab=dipendenti")).toBe(false);
    expect(puoVedere("amm", "/")).toBe(true);
  });
  it("nega ciò che non conosce", () => expect(puoVedere("ceo", "/altro")).toBe(false));
});

describe("passoAcquisto", () => {
  it("dice a chi tocca il prossimo passo di una richiesta di acquisto", () => {
    expect(passoAcquisto("In attesa", "amm")).toBe("decidi");
    expect(passoAcquisto("In attesa", "ceo")).toBe("decidi");
    expect(passoAcquisto("In attesa", "mag")).toBeNull();
    expect(passoAcquisto("Approvata", "mag")).toBe("ordina");
    expect(passoAcquisto("Ordinata", "mag")).toBe("arrivo");
    expect(passoAcquisto("Ordinata", "amm")).toBeNull();
    expect(passoAcquisto("Arrivata", "ceo")).toBeNull();
    expect(passoAcquisto("Rifiutata", "ceo")).toBeNull();
  });
});

describe("disponibilita (#29)", () => {
  const base = { servizio: false, segnalato: false, prelevato: false, qty: 2, giacenza: 5, inCodaPrima: 0 };
  it("una voce personalizzata è fuori catalogo, anche dopo il prelievo; se segnalata, manca", () => {
    const voce = { servizio: false, segnalato: false, prelevato: true, qty: 2, giacenza: 0, inCodaPrima: 0, fuoriCatalogo: true };
    expect(disponibilita(voce).stato).toBe("Fuori catalogo");
    expect(disponibilita({ ...voce, segnalato: true }).stato).toBe("Mancante");
    expect(disponibilita({ ...voce, servizio: true }).stato).toBe("Servizio");
  });
  it("dice se il pezzo è prelevato, disponibile, impegnato o mancante", () => {
    expect(disponibilita({ ...base, prelevato: true }).stato).toBe("Prelevato");
    expect(disponibilita(base).stato).toBe("Disponibile");
    expect(disponibilita({ ...base, inCodaPrima: 4 }).stato).toBe("Impegnato");
    expect(disponibilita({ ...base, giacenza: 1 }).stato).toBe("Mancante");
  });
  it("la segnalazione del tecnico vale più della giacenza", () => {
    expect(disponibilita({ ...base, prelevato: true, segnalato: true })).toEqual({ stato: "Mancante", colore: "red" });
  });
  it("un servizio non ha giacenza", () => {
    expect(disponibilita({ ...base, servizio: true, giacenza: 0 }).stato).toBe("Servizio");
  });
});
