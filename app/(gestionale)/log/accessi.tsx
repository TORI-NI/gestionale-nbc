import { and, desc, eq, gte, lt } from "drizzle-orm";
import { type CampoFiltro, Filtri } from "@/components/filtri";
import { Paginatore, Tabella, Tag } from "@/components/ui";
import { db } from "@/db";
import { registroAccessi } from "@/db/schema";
import { ESITI_ACCESSO, type EsitoAccesso } from "@/lib/accessi";
import { istante } from "@/lib/formato";
import { dataValida, giornoSuccessivo, inizioGiornoRoma } from "@/lib/giorni-roma";
import { quanti, sfoglia, testoFiltro } from "@/lib/pagine";
import { contiene } from "@/server/elenchi";

type Parametri = { q?: string; esito?: string; da?: string; a?: string; pagina?: string };

const COLORE: Partial<Record<EsitoAccesso, "grn" | "amb" | "red" | "blu">> = {
  Accesso: "grn",
  "Password errata": "amb",
  "Rifiutato: account bloccato": "amb",
  "Blocco temporaneo": "red",
  "Blocco permanente": "red",
  "Richiesta sblocco": "blu",
  Sblocco: "grn",
};

const EVENTI = ["evento", "eventi"] as const;
const FILTRI: CampoFiltro[] = [
  { tipo: "cerca", nome: "q", etichetta: "Cerca un indirizzo email" },
  { tipo: "scelta", nome: "esito", etichetta: "Esito", voci: [{ valore: "", testo: "Tutti gli esiti" }, ...ESITI_ACCESSO.map((e) => ({ valore: e, testo: e }))] },
  { tipo: "data", nome: "da", etichetta: "Dal" },
  { tipo: "data", nome: "a", etichetta: "Al" },
];

/** Registro accessi (#63): consultabile da CEO e Amministrazione, come il log attività. */
export async function RegistroAccessi({ filtri: p }: { filtri: Parametri }) {
  const q = testoFiltro(p.q);
  const esito = ESITI_ACCESSO.find((e) => e === p.esito);
  const da = dataValida(p.da);
  const a = dataValida(p.a);
  const filtro = and(
    contiene(q, registroAccessi.email),
    esito ? eq(registroAccessi.esito, esito) : undefined,
    da ? gte(registroAccessi.creatoIl, inizioGiornoRoma(da)) : undefined,
    a ? lt(registroAccessi.creatoIl, inizioGiornoRoma(giornoSuccessivo(a))) : undefined,
  );
  const elenco = await sfoglia(p.pagina, db().$count(registroAccessi, filtro), (limit, offset) =>
    db().query.registroAccessi.findMany({ where: filtro, with: { persona: { columns: { nome: true } } }, orderBy: [desc(registroAccessi.creatoIl), desc(registroAccessi.id)], limit, offset }),
  );
  const valori = { q, esito: esito ?? "", da: da ?? "", a: a ?? "" };

  return (
    <>
      <Filtri base="/log" fissi={{ tab: "accessi" }} campi={FILTRI} valori={valori} riassunto={quanti(elenco.totale, EVENTI)} />
      <Tabella colonne={["Data e ora", "Email", "Dipendente", "Esito", "Dettagli", "Indirizzo IP"]}>
        {elenco.righe.map((r) => (
          <tr key={r.id} className={`riga c-${COLORE[r.esito] ?? "gry"}`}>
            <td className="small">{istante(r.creatoIl)}</td>
            <td className="small">{r.email}</td>
            <td>{r.persona ? <b>{r.persona.nome}</b> : <span className="mut small">Non nel personale</span>}</td>
            <td><Tag colore={COLORE[r.esito]}>{r.esito}</Tag></td>
            <td className="small">{r.nota}</td>
            <td className="small mut">{r.ip || "—"}</td>
          </tr>
        ))}
        {elenco.totale === 0 && (
          <tr>
            <td colSpan={6} className="mut">
              Nessun accesso trovato con questi filtri.
            </td>
          </tr>
        )}
      </Tabella>
      <Paginatore base="/log" parametri={{ tab: "accessi", ...valori }} elenco={elenco} nomi={EVENTI} />
      <p className="small mut" style={{ marginTop: 12 }}>
        Il registro non contiene mai password. Raccoglie gli accessi da quando è stato attivato.
      </p>
    </>
  );
}
