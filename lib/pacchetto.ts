import { mese } from "./formato";

/** Pacchetto mensile per lo studio commercialista: stessi dati in JSON o in CSV. */
export type FormatoPacchetto = "json" | "csv";

export type DatiPacchetto = {
  periodo: string; // AAAA-MM
  azienda: string;
  assenze: { dipendente: string; tipo: string; dal: string; al: string }[];
  bolle: { numero: string; data: string; cliente: string }[];
};

export const formatoPacchetto = (valore: string | null): FormatoPacchetto => (valore === "csv" ? "csv" : "json");

// Le virgolette proteggono i separatori; l'apice iniziale evita che Excel esegua un testo come formula.
const cella = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replaceAll('"', '""')}"`;

const INTESTAZIONE_CSV = ["Sezione", "Dipendente o cliente", "Tipo o numero DDT", "Dal o data", "Al"];

function comeCsv({ assenze, bolle }: DatiPacchetto) {
  const righe = [
    INTESTAZIONE_CSV,
    ...assenze.map((a) => ["Permessi e ferie", a.dipendente, a.tipo, a.dal, a.al]),
    ...bolle.map((d) => ["DDT emessi", d.cliente, d.numero, d.data, ""]),
  ];
  // BOM e ";" perché Excel in italiano apra il file con accenti e colonne giuste
  return "﻿" + righe.map((r) => r.map(cella).join(";")).join("\r\n");
}

const comeJson = ({ periodo, azienda, assenze, bolle }: DatiPacchetto) =>
  JSON.stringify({ periodo: mese(periodo), azienda, permessi_e_ferie_approvati: assenze, ddt_emessi: bolle }, null, 2);

export function creaPacchetto(formato: FormatoPacchetto, dati: DatiPacchetto) {
  const csv = formato === "csv";
  return {
    corpo: csv ? comeCsv(dati) : comeJson(dati),
    tipo: csv ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
    nomeFile: `pacchetto-${dati.periodo}.${formato}`,
  };
}
