import type { NomeIcona } from "@/components/icona";

/** Voci del menu: indirizzo, nome, icona e gruppo. Danno anche il percorso in cima a ogni pagina (#102). */
export const MENU: [href: string, nome: string, icona: NomeIcona, gruppo: string][] = [
  ["/", "Panoramica", "dash", ""],
  ["/approvazioni", "Validazioni CEO", "approvazioni", ""],
  ["/clienti", "Clienti", "clienti", "Commerciale"],
  ["/trattative", "Trattative", "trattative", "Commerciale"],
  ["/preventivi", "Preventivi", "preventivi", "Commerciale"],
  ["/analisi", "Analisi vendite", "euro", "Commerciale"],
  ["/calendario", "Calendario condiviso", "calendario", "Commerciale"],
  ["/ordini", "Ordini & Assemblaggio", "ordini", "Magazzino e assemblaggio"],
  ["/inventario", "Magazzino", "inventario", "Magazzino e assemblaggio"],
  ["/hr", "HR & Permessi", "hr", "Amministrazione"],
  ["/commercialista", "Commercialista esterno", "commercialista", "Amministrazione"],
  ["/spazio", "Il mio spazio", "spazio", "Area Personale"],
];

/** Classe CSS con il colore del gruppo (#102, versione A): ripetuto nel menu e in cima alla pagina. */
const COLORE: Record<string, string> = { Commerciale: "g-blu", "Magazzino e assemblaggio": "g-ara", Amministrazione: "g-ver", "Area Personale": "g-vio" };
export const coloreGruppo = (gruppo: string) => COLORE[gruppo] ?? "";
