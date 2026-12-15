import { FinestraModulo } from "@/components/azioni";
import { Campo, Scelta, Tag } from "@/components/ui";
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

/** Riquadro «Scadenza e promemoria» nella scheda del preventivo, con la modifica per chi vende. */
export function RiquadroScadenza({ p, modificabile }: { p: Preventivo; modificabile: boolean }) {
  return (
    <div className="card" style={{ marginBottom: 14 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2 style={{ margin: 0 }}>Scadenza e promemoria</h2>
        {modificabile && (
          <FinestraModulo titolo={`Scadenza · ${p.codice}`} bottone="Modifica scadenza" classe="btn sm" azione={salvaScadenza} dati={{ id: p.id, aggiornatoIl: p.aggiornatoIl.toISOString() }} invia="Salva">
            <div className="grid g2">
              <Campo etichetta="Scadenza *">
                <input className="in" type="date" name="scadenza" required defaultValue={p.scadenza ?? ""} />
              </Campo>
              <Campo etichetta="Avvisami giorni prima" aiuto="Da 0 a 60">
                <input className="in" type="number" name="promemoriaGiorni" min="0" max="60" required defaultValue={p.promemoriaGiorni} />
              </Campo>
              <Campo etichetta="Priorità">
                <Scelta name="priorita" voci={PRIORITA_ALERT} defaultValue={p.priorita} />
              </Campo>
            </div>
            <Campo etichetta="Note per il follow-up">
              <textarea className="in" name="notaScadenza" rows={3} maxLength={1000} defaultValue={p.notaScadenza} placeholder="Es. Richiamare il titolare dopo le 17" />
            </Campo>
            <Campo etichetta="Motivo della proroga" aiuto={`Oltre ${GIORNI_PROROGA} giorni dalla data del preventivo, o se è già scaduto, la nuova data va approvata dal CEO.`}>
              <input className="in" name="motivo" maxLength={500} />
            </Campo>
          </FinestraModulo>
        )}
      </div>
      <p style={{ margin: "8px 0" }}>
        {p.scadenza ? (
          <>
            Scade il <b>{giorno(p.scadenza)}</b> · avviso {p.promemoriaGiorni === 0 ? "il giorno stesso" : `${p.promemoriaGiorni} giorni prima`}{" "}
          </>
        ) : (
          "Nessuna scadenza impostata "
        )}
        <EtichetteScadenza p={p} />
      </p>
      {p.notaScadenza && <p className="small" style={{ whiteSpace: "pre-wrap", margin: 0 }}>{p.notaScadenza}</p>}
    </div>
  );
}
