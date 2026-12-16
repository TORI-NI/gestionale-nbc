import { creaCsv, importo } from "./csv";
import { mese } from "./formato";

/** Pacchetto mensile per lo studio commercialista: stessi dati in JSON o in CSV (#72: con i preventivi accettati). */
export type FormatoPacchetto = "json" | "csv";

export type DatiPacchetto = {
  periodo: string; // AAAA-MM
  azienda: string;
  assenze: { dipendente: string; tipo: string; dal: string; al: string }[];
  bolle: { numero: string; data: string; cliente: string }[];
  // #72: le vendite del mese da fatturare
  preventivi: { codice: string; data: string; cliente: string; pivaOCf: string; sdi: string; imponibile: number; iva: number; totale: number }[];
};

export const formatoPacchetto = (valore: string | null): FormatoPacchetto => (valore === "csv" ? "csv" : "json");


const INTESTAZIONE_CSV = ["Sezione", "Dipendente o cliente", "Tipo o numero", "Dal o data", "Al", "P.IVA o CF", "SDI o PEC", "Imponibile", "IVA", "Totale"];


function comeCsv({ assenze, bolle, preventivi }: DatiPacchetto) {
  const righe = [
    ...preventivi.map((p) => ["Preventivi accettati", p.cliente, p.codice, p.data, "", p.pivaOCf, p.sdi, importo(p.imponibile), importo(p.iva), importo(p.totale)]),
    ...assenze.map((a) => ["Permessi e ferie", a.dipendente, a.tipo, a.dal, a.al, "", "", "", "", ""]),
    ...bolle.map((d) => ["DDT emessi", d.cliente, d.numero, d.data, "", "", "", "", "", ""]),
  ];
  return creaCsv(INTESTAZIONE_CSV, righe);
}

const comeJson = ({ periodo, azienda, assenze, bolle, preventivi }: DatiPacchetto) =>
  JSON.stringify(
    {
      periodo: mese(periodo),
      azienda,
      preventivi_accettati: preventivi.map((p) => ({ codice: p.codice, data: p.data, cliente: p.cliente, piva_o_cf: p.pivaOCf, sdi: p.sdi, imponibile: p.imponibile, iva: p.iva, totale: p.totale })),
      permessi_e_ferie_approvati: assenze,
      ddt_emessi: bolle,
    },
    null,
    2,
  );

export function creaPacchetto(formato: FormatoPacchetto, dati: DatiPacchetto) {
  const csv = formato === "csv";
  return {
    corpo: csv ? comeCsv(dati) : comeJson(dati),
    tipo: csv ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
    nomeFile: `pacchetto-${dati.periodo}.${formato}`,
  };
}
