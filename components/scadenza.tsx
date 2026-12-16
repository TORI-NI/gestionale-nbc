import { FinestraModulo } from "@/components/azioni";
import { Campo, Scelta, Sezione, Tag } from "@/components/ui";
import type { preventivi } from "@/db/schema";
import type { Colore } from "@/lib/dominio";
import { giorno, oggi } from "@/lib/formato";
import { PRIORITA_ALERT, type StatoAlert, statoScadenza } from "@/lib/scadenze";
import { GIORNI_PROROGA } from "@/lib/permessi-commerciali";
import { salvaScadenza } from "@/server/commerciale";

type Preventivo = typeof preventivi.$inferSelect;

const COLORE_STATO: Record<StatoAlert, Colore> = { Programmato: "blu", "In scadenza": "amb", Scaduto: "red", Chiuso: "gry" };
const COLORE_PRIORITA: Record<Preventivo["priorita"], Colore> = { Bassa: "gry", Media: "blu", Alta: "red" };

/** Etichette dell'alert: stato, tipo e priorità (#37). */
export function EtichetteScadenza({ p, conTipo = true }: { p: Preventivo; conTipo?: boolean }) {
  const s = statoScadenza(p, oggi());
  return (
    <span className="row" style={{ gap: 4, display: "inline-flex" }}>
      <Tag colore={COLORE_STATO[s.stato]}>{s.stato}</Tag>
      {conTipo && s.stato !== "Chiuso" && <Tag>{s.tipo}</Tag>}
      {s.stato !== "Chiuso" && <Tag colore={COLORE_PRIORITA[p.priorita]}>Priorità {p.priorita.toLowerCase()}</Tag>}
    </span>
  );
}

const ModificaScadenza = ({ p }: { p: Preventivo }) => (
  <FinestraModulo titolo="Scadenza e promemoria" sotto={p.codice} bottone="Modifica scadenza" classe="collegamento" azione={salvaScadenza} dati={{ id: p.id, aggiornatoIl: p.aggiornatoIl.toISOString() }} invia="Salva">
    <Sezione titolo="Scadenza">
      <Campo etichetta="Data *">
        <input className="in" type="date" name="scadenza" required defaultValue={p.scadenza ?? ""} />
      </Campo>
      <Campo etichetta="Motivo della proroga" aiuto={`Oltre ${GIORNI_PROROGA} giorni dalla data del preventivo, o se è già scaduto, la nuova data va approvata dal CEO.`}>
        <input className="in" name="motivo" maxLength={500} />
      </Campo>
    </Sezione>
    <Sezione titolo="Promemoria">
      <Campo etichetta="Avvisami giorni prima" aiuto="Da 0 a 60">
        <input className="in" type="number" name="promemoriaGiorni" min="0" max="60" required defaultValue={p.promemoriaGiorni} />
      </Campo>
      <Campo etichetta="Priorità">
        <Scelta name="priorita" voci={PRIORITA_ALERT} defaultValue={p.priorita} />
      </Campo>
      <Campo etichetta="Note per il follow-up" largo>
        <textarea className="in" name="notaScadenza" rows={3} maxLength={1000} defaultValue={p.notaScadenza} placeholder="Es. Richiamare il titolare dopo le 17" />
      </Campo>
    </Sezione>
  </FinestraModulo>
);

/** Scadenza, promemoria e note nei dettagli del preventivo, con la modifica per chi vende. */
export const DettaglioScadenza = ({ p, modificabile }: { p: Preventivo; modificabile: boolean }) => (
  <>
    {p.scadenza ? (
      <>
        <b>{giorno(p.scadenza)}</b> <EtichetteScadenza p={p} />
        <div className="small mut">avviso {p.promemoriaGiorni === 0 ? "il giorno stesso" : `${p.promemoriaGiorni} giorni prima`}</div>
      </>
    ) : (
      "Nessuna"
    )}
    {p.notaScadenza && <div className="small" style={{ whiteSpace: "pre-wrap" }}>{p.notaScadenza}</div>}
    {modificabile && (
      <div>
        <ModificaScadenza p={p} />
      </div>
    )}
  </>
);
