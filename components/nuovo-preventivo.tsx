import { creaPreventivo } from "@/server/commerciale";
import { FinestraModulo } from "./azioni";
import { Campo, Scelta } from "./ui";

export type ModelloSalvato = { id: number; nome: string };

export const NuovoPreventivo = ({ clienti, modelli = [] }: { clienti: { id: number; nome: string }[]; modelli?: ModelloSalvato[] }) => (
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
  </FinestraModulo>
);
