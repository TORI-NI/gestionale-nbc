import "server-only";
import { asc, desc, isNotNull } from "drizzle-orm";
import { db } from "@/db";
import { clienti, eventi, ordini, preventivi } from "@/db/schema";
import type { PreventivoAnalisi } from "@/lib/analisi";
import { statoCliente } from "@/lib/cliente";
import { creaCsv, importo } from "@/lib/csv";
import { totali } from "@/lib/dominio";
import { isoData } from "@/lib/formato";
import { creaIcs } from "@/lib/ics";
import { analizzaVendite, valutaClienti } from "@/lib/analisi";

/** File scaricabile: corpo, tipo e nome. Le autorizzazioni le controlla la route prima di chiamare. */
export type File = { corpo: string; tipo: string; nomeFile: string };
const CSV = "text/csv; charset=utf-8";
const conData = (base: string, est: string) => `${base}-${isoData(new Date())}.${est}`;

export async function esportaClienti(): Promise<File> {
  const elenco = await db().query.clienti.findMany({ with: { responsabile: true }, orderBy: asc(clienti.nome) });
  const righe = elenco.map((c) => [
    c.codice, c.nome, c.tipo, statoCliente(c), c.email, c.telefono, c.indirizzo, c.piva, c.codiceFiscale, c.sdi, c.canale, c.responsabile.nome, isoData(c.creatoIl), c.archiviatoIl ? isoData(c.archiviatoIl) : "",
  ]);
  const intestazione = ["Codice", "Nome", "Tipo", "Stato", "Email", "Telefono", "Indirizzo", "P.IVA", "Codice fiscale", "SDI o PEC", "Canale", "Commerciale", "Creato il", "Archiviato il"];
  return { corpo: creaCsv(intestazione, righe), tipo: CSV, nomeFile: conData("clienti", "csv") };
}

export async function esportaPreventivi(): Promise<File> {
  const elenco = await db().query.preventivi.findMany({ with: { cliente: true, responsabile: true, righe: true }, orderBy: desc(preventivi.id) });
  const righe = elenco.map((p) => {
    const t = totali(p.righe);
    return [p.codice, isoData(p.creatoIl), p.titolo, p.cliente.nome, p.responsabile.nome, p.stato, p.versione, p.scadenza ?? "", p.righe.length, importo(t.netto), importo(t.iva), importo(t.totale), importo(t.margine), importo(t.scontoMassimo)];
  });
  const intestazione = ["Codice", "Data", "Titolo", "Cliente", "Commerciale", "Stato", "Versione", "Scadenza", "Righe", "Imponibile", "IVA", "Totale", "Margine %", "Sconto max %"];
  return { corpo: creaCsv(intestazione, righe), tipo: CSV, nomeFile: conData("preventivi", "csv") };
}

export async function esportaCalendario(formato: "csv" | "ics"): Promise<File> {
  const elenco = await db().query.eventi.findMany({ with: { persona: true, cliente: true }, orderBy: [asc(eventi.data), asc(eventi.ora)] });
  if (formato === "ics") {
    const corpo = creaIcs(
      "GestionaleToriniDemo",
      elenco.map((e) => ({
        uid: `evento-${e.id}@gestionaletorinidemo`,
        data: e.data,
        ora: e.ora,
        titolo: e.cliente ? `${e.titolo} · ${e.cliente.nome}` : e.titolo,
        descrizione: `${e.tipo} · ${e.persona.nome}`,
      })),
    );
    return { corpo, tipo: "text/calendar; charset=utf-8", nomeFile: conData("calendario", "ics") };
  }
  const righe = elenco.map((e) => [e.data, e.ora.slice(0, 5), e.titolo, e.tipo, e.persona.nome, e.cliente?.nome ?? ""]);
  return { corpo: creaCsv(["Data", "Ora", "Titolo", "Tipo", "Persona", "Cliente"], righe), tipo: CSV, nomeFile: conData("calendario", "csv") };
}

/**
 * Preventivi pronti per l'analisi. La data di un preventivo accettato è quella dell'ordine
 * (come nel pacchetto per il commercialista): è il giorno in cui la vendita è avvenuta.
 */
export async function preventiviPerAnalisi(): Promise<PreventivoAnalisi[]> {
  const [elenco, accettazioni] = await Promise.all([
    db().query.preventivi.findMany({ with: { cliente: true, responsabile: true, righe: true } }),
    db().select({ preventivoId: ordini.preventivoId, il: ordini.creatoIl }).from(ordini).where(isNotNull(ordini.preventivoId)),
  ]);
  const accettatoIl = new Map(accettazioni.map((a) => [a.preventivoId, a.il]));
  return elenco.map((p) => ({
    codice: p.codice,
    stato: p.stato,
    data: isoData(accettatoIl.get(p.id) ?? p.creatoIl),
    cliente: { codice: p.cliente.codice, nome: p.cliente.nome },
    responsabile: p.responsabile.nome,
    righe: p.righe,
    giorniDecisione: p.inviatoIl && p.decisoIl ? Math.max(0, Math.round((p.decisoIl.getTime() - p.inviatoIl.getTime()) / 86_400_000)) : null,
  }));
}

/** #109: valutazione di ogni cliente per codice, per la lista clienti e la scheda. */
export const valutazioniClienti = async () => new Map(valutaClienti(await preventiviPerAnalisi(), isoData(new Date())).map((v) => [v.codice, v]));

export async function esportaVendite(): Promise<File> {
  const { totale, perMese, perCommerciale } = analizzaVendite(await preventiviPerAnalisi());
  const riga = (gruppo: string, chiave: string, r: typeof totale) => [
    gruppo, chiave, r.preventivi, r.accettati, r.rifiutati, r.aperti, importo(r.conversione), importo(r.venduto), importo(r.margine), importo(r.marginePercento), importo(r.valoreMedio), importo(r.inTrattativa),
  ];
  const intestazione = ["Vista", "Periodo o commerciale", "Preventivi", "Accettati", "Non accettati", "Aperti", "Conversione %", "Venduto (imponibile)", "Margine €", "Margine %", "Valore medio", "In trattativa"];
  const righe = [riga("Totale", "Tutto", totale), ...perMese.map((m) => riga("Mese", m.chiave, m)), ...perCommerciale.map((c) => riga("Commerciale", c.chiave, c))];
  return { corpo: creaCsv(intestazione, righe), tipo: CSV, nomeFile: conData("analisi-vendite", "csv") };
}

export async function esportaValutazione(): Promise<File> {
  const valutati = valutaClienti(await preventiviPerAnalisi(), isoData(new Date()));
  const intestazione = ["Classe", "Punteggio", "Codice", "Cliente", "Venduto (imponibile)", "Preventivi", "Accettati", "Non accettati", "Conversione %", "Giorni per decidere", "Margine %", "Ultimo acquisto", "In trattativa"];
  const righe = valutati.map((c) => [c.classe, c.punteggio, c.codice, c.nome, importo(c.venduto), c.preventivi, c.accettati, c.rifiutati, importo(c.conversione), c.giorniDecisione === null ? "" : importo(c.giorniDecisione), importo(c.marginePercento), c.ultimoAcquisto, importo(c.inTrattativa)]);
  return { corpo: creaCsv(intestazione, righe), tipo: CSV, nomeFile: conData("valutazione-clienti", "csv") };
}
