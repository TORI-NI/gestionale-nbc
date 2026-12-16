import { creaPreventivo } from "@/server/commerciale";
import { FinestraModulo } from "./azioni";
import { Campo, Scelta } from "./ui";

export type ModelloSalvato = { id: number; nome: string };
/** Trattativa aperta a cui collegare il preventivo; il server controlla che sia dello stesso cliente. */
export type TrattativaAperta = { id: number; titolo: string; cliente: string };

export const NuovoPreventivo = ({ clienti, modelli = [], trattative = [] }: { clienti: { id: number; nome: string }[]; modelli?: ModelloSalvato[]; trattative?: TrattativaAperta[] }) => (
  <FinestraModulo titolo="Nuovo preventivo" bottone="+ Nuovo preventivo" classe="btn pri" azione={creaPreventivo} invia="Crea preventivo">
    <div className="grid g2">
      <Campo etichetta="Cliente">
        <Scelta name="clienteId" voci={clienti.map((c) => ({ valore: c.id, testo: c.nome }))} />
      </Campo>
      <Campo etichetta="Modello base">
        <Scelta
          name="modello"
          voci={[
            { valore: "custom", testo: "Setup PC Workstation Custom completo" },
            { valore: "peri", testo: "Kit Periferiche + Monitor" },
            { valore: "vuoto", testo: "Preventivo vuoto" },
            // #70: modelli salvati dai commerciali
            ...modelli.map((m) => ({ valore: `m-${m.id}`, testo: `Modello salvato: ${m.nome}` })),
          ]}
        />
      </Campo>
    </div>
    <div style={{ marginTop: 10 }}>
      <Campo etichetta="Titolo proposta">
        <input className="in" name="titolo" required defaultValue="Fornitura Setup Hardware Custom" />
      </Campo>
    </div>
    {trattative.length > 0 && (
      <div style={{ marginTop: 10 }}>
        <Campo etichetta="Trattativa collegata">
          <Scelta name="trattativaId" defaultValue="" voci={[{ valore: "", testo: "Nessuna trattativa" }, ...trattative.map((t) => ({ valore: t.id, testo: `${t.cliente} · ${t.titolo}` }))]} />
        </Campo>
        <p className="small mut" style={{ margin: "6px 0 0" }}>
          Stesso cliente del preventivo. All&apos;invio la trattativa passa a «Preventivo inviato», all&apos;accettazione a «Vinta».
        </p>
      </div>
    )}
  </FinestraModulo>
);
