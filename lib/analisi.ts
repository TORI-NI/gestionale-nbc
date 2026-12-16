import { type RigaPrezzo, totali } from "./dominio";

/** Analisi delle vendite e valutazione dei clienti: funzioni pure, i dati li carica il server. */

export type PreventivoAnalisi = {
  codice: string;
  stato: string;
  data: string; // AAAA-MM-GG di creazione
  cliente: { codice: string; nome: string };
  responsabile: string;
  righe: RigaPrezzo[];
};

const ACCETTATO = "Accettato";
// #105: «Non accettato» è il no del cliente. «Rifiutato» è il no del CEO: il preventivo torna
// modificabile, quindi resta aperto e conta nel valore in trattativa.
const PERSO = "Non accettato";
const CHIUSI = new Set([ACCETTATO, PERSO]);
const arrotonda = (n: number) => Math.round(n * 100) / 100;
const percento = (parte: number, tutto: number) => (tutto ? Math.round((parte / tutto) * 1000) / 10 : 0);

export type Riepilogo = {
  preventivi: number;
  accettati: number;
  rifiutati: number;
  aperti: number;
  /** accettati su chiusi dal cliente (accettati + non accettati), in percentuale */
  conversione: number;
  venduto: number;
  margine: number;
  marginePercento: number;
  valoreMedio: number;
  inTrattativa: number;
};

function riepiloga(elenco: PreventivoAnalisi[]): Riepilogo {
  // totali().margine è una percentuale: il costo in euro si somma dalle righe
  const conTotali = elenco.map((p) => ({ ...p, t: totali(p.righe), costo: p.righe.reduce((s, r) => s + r.costo * r.qty, 0) }));
  const accettati = conTotali.filter((p) => p.stato === ACCETTATO);
  const rifiutati = conTotali.filter((p) => p.stato === PERSO).length;
  const venduto = arrotonda(accettati.reduce((s, p) => s + p.t.netto, 0));
  const costo = accettati.reduce((s, p) => s + p.costo, 0);
  const margine = arrotonda(venduto - costo);
  return {
    preventivi: elenco.length,
    accettati: accettati.length,
    rifiutati,
    aperti: elenco.length - accettati.length - rifiutati,
    conversione: percento(accettati.length, accettati.length + rifiutati),
    venduto,
    margine,
    marginePercento: percento(margine, venduto),
    valoreMedio: accettati.length ? arrotonda(venduto / accettati.length) : 0,
    inTrattativa: arrotonda(conTotali.filter((p) => !CHIUSI.has(p.stato)).reduce((s, p) => s + p.t.netto, 0)),
  };
}

function gruppi(elenco: PreventivoAnalisi[], chiave: (p: PreventivoAnalisi) => string): [string, PreventivoAnalisi[]][] {
  const mappa = new Map<string, PreventivoAnalisi[]>();
  for (const p of elenco) mappa.set(chiave(p), [...(mappa.get(chiave(p)) ?? []), p]);
  return [...mappa];
}

const raggruppa = (elenco: PreventivoAnalisi[], chiave: (p: PreventivoAnalisi) => string) => gruppi(elenco, chiave).map(([k, v]) => ({ chiave: k, ...riepiloga(v) }));

export function analizzaVendite(elenco: PreventivoAnalisi[]) {
  return {
    totale: riepiloga(elenco),
    perMese: raggruppa(elenco, (p) => p.data.slice(0, 7)).sort((a, b) => a.chiave.localeCompare(b.chiave)),
    perCommerciale: raggruppa(elenco, (p) => p.responsabile).sort((a, b) => b.venduto - a.venduto),
  };
}

export type Classe = "A" | "B" | "C" | "D";

export type ValutazioneCliente = Riepilogo & { codice: string; nome: string; ultimoAcquisto: string; punteggio: number; classe: Classe };

/**
 * Punteggio 0–100 da quattro fattori: quanto compra (40, rispetto al cliente migliore), quanto spesso
 * accetta (25), quanto è redditizio (20, margine al 40% o più = pieno) e quanto è recente (15, ultimo
 * acquisto entro 90 giorni = pieno, poi cala fino a zero a un anno). Chi non ha mai comprato è D.
 */
export function valutaClienti(elenco: PreventivoAnalisi[], oggi: string): ValutazioneCliente[] {
  const base = gruppi(elenco, (p) => p.cliente.codice).map(([, g]) => {
    const acquisti = g.filter((p) => p.stato === ACCETTATO).map((p) => p.data).sort();
    return { codice: g[0].cliente.codice, nome: g[0].cliente.nome, ultimoAcquisto: acquisti.at(-1) ?? "", ...riepiloga(g) };
  });
  const massimo = Math.max(0, ...base.map((c) => c.venduto));
  const giorniDa = (iso: string) => (Date.parse(oggi) - Date.parse(iso)) / 86_400_000;
  return base
    .map((c) => {
      const recenza = c.ultimoAcquisto ? Math.max(0, Math.min(1, (365 - giorniDa(c.ultimoAcquisto)) / (365 - 90))) : 0;
      const punteggio = c.accettati
        ? Math.round((massimo ? (c.venduto / massimo) * 40 : 0) + (c.conversione / 100) * 25 + Math.min(1, c.marginePercento / 40) * 20 + recenza * 15)
        : 0;
      const classe: Classe = !c.accettati ? "D" : punteggio >= 70 ? "A" : punteggio >= 45 ? "B" : "C";
      return { ...c, punteggio, classe };
    })
    .sort((a, b) => b.punteggio - a.punteggio || b.venduto - a.venduto);
}

export const DESCRIZIONE_CLASSE: Record<Classe, string> = {
  A: "Cliente chiave: compra molto, spesso e con buon margine",
  B: "Cliente solido: da seguire con continuità",
  C: "Cliente occasionale: da riattivare",
  D: "Nessun acquisto ancora: solo preventivi",
};
