import { STATI_ORDINE, type StatoOrdine } from "./dominio";

/** #106: codice segreto del link per il cliente: 24 byte casuali, 32 caratteri sicuri in un indirizzo. */
export function generaCodicePubblico() {
  const byte = new Uint8Array(24);
  crypto.getRandomValues(byte);
  return btoa(String.fromCharCode(...byte)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const formatoCodicePubblico = (c: string) => /^[A-Za-z0-9_-]{32}$/.test(c);

export const percorsoCliente = (ordine: string, codicePubblico: string) => `/segui/${encodeURIComponent(ordine)}?c=${codicePubblico}`;

// Nomi dei passi pensati per il cliente, nell'ordine degli stati interni
const PASSI: Record<StatoOrdine, string> = {
  "Da preparare": "Ordine confermato",
  "Assegnato al tecnico": "Preso in carico",
  "In assemblaggio": "In assemblaggio",
  "Test & collaudo": "Collaudo",
  "Pronto / Spedito": "Pronto",
};

type OrdineInterno = {
  codice: string;
  titolo: string;
  stato: StatoOrdine;
  corriere: string | null;
  tracking: string;
  prelevatoIl: Date | null;
  notaCliente: string;
  notaClienteIl: Date | null;
  creatoIl: Date;
  cliente: { nome: string };
};

/**
 * Quello che il cliente può vedere del suo ordine. Si sceglie campo per campo:
 * niente note tecniche, nomi dei dipendenti, prezzi, costi o cronologia interna.
 */
export function vistaPubblica(o: OrdineInterno) {
  const attuale = STATI_ORDINE.indexOf(o.stato);
  const spedito = o.stato === "Pronto / Spedito" && !!o.corriere;
  const passi = STATI_ORDINE.map((s, i) => ({
    nome: s === "Pronto / Spedito" && spedito ? "Spedito" : PASSI[s],
    fatto: i <= attuale,
    attuale: i === attuale,
  }));
  const cronologia = [
    { quando: o.creatoIl, testo: "Ordine confermato" },
    ...(o.prelevatoIl ? [{ quando: o.prelevatoIl, testo: "Componenti preparati in magazzino" }] : []),
    ...(o.notaCliente && o.notaClienteIl ? [{ quando: o.notaClienteIl, testo: "Nuovo messaggio da NB Computers" }] : []),
  ].sort((a, b) => b.quando.getTime() - a.quando.getTime());
  return {
    codice: o.codice,
    titolo: o.titolo,
    cliente: o.cliente.nome,
    stato: passi[attuale]?.nome ?? "Ordine confermato",
    concluso: o.stato === "Pronto / Spedito",
    passi,
    cronologia,
    nota: o.notaCliente || null,
    spedizione: spedito ? { corriere: o.corriere!, tracking: o.tracking || null } : null,
  };
}

export type VistaPubblica = ReturnType<typeof vistaPubblica>;
