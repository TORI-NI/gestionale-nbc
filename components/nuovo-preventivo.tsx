import { creaPreventivo } from "@/server/commerciale";
import { FinestraModulo } from "./azioni";
import { ClienteETrattativa, type TrattativaAperta } from "./cliente-trattativa";
import { Campo, Scelta, Sezione } from "./ui";

export type ModelloSalvato = { id: number; nome: string };

type Props = {
  modelli?: ModelloSalvato[];
  clienti?: { id: number; nome: string }[];
  /** Trattative aperte tra cui scegliere, filtrate poi per cliente. */
  trattative?: TrattativaAperta[];
  /** Dalla finestra di una trattativa: cliente già deciso, oggetto proposto e preventivo collegato da subito. */
  trattativa?: { id: number; clienteId: number; cliente: string; titolo: string };
};

export const NuovoPreventivo = ({ clienti = [], modelli = [], trattative = [], trattativa: t }: Props) => (
  <FinestraModulo
    titolo="Nuovo preventivo"
    sotto={t ? `${t.cliente} · si collega alla trattativa «${t.titolo}»` : "Nasce in bozza: voci, quantità e sconti si sistemano dopo"}
    bottone={t ? "Crea preventivo" : "+ Nuovo preventivo"}
    classe={t ? "btn sm" : "btn pri"}
    azione={creaPreventivo}
    dati={t && { clienteId: t.clienteId, trattativaId: t.id }}
    invia="Crea preventivo"
  >
    <Sezione titolo="Proposta">
      <Campo etichetta="Titolo *" largo>
        <input className="in forte" name="titolo" required maxLength={200} defaultValue={t?.titolo ?? "Fornitura Setup Hardware Custom"} />
      </Campo>
      {!t && <ClienteETrattativa clienti={clienti.map(({ id, nome }) => ({ id, nome }))} trattative={trattative} />}
    </Sezione>
    <Sezione titolo="Da cosa partire" nota="Le voci si possono sempre aggiungere e togliere">
      <Campo etichetta="Modello" largo>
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
    </Sezione>
  </FinestraModulo>
);
