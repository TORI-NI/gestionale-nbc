import type { preventivoRighe } from "@/db/schema";
import { aggiungiVocePersonalizzata, modificaVocePersonalizzata } from "@/server/commerciale";
import { FinestraModulo } from "./azioni";
import { Campo, Segmenti, Sezione } from "./ui";

type Riga = typeof preventivoRighe.$inferSelect;

/** Voce scritta a mano, per ciò che non è in catalogo; con `riga` ne corregge una già presente. */
export const VocePersonalizzata = ({ preventivoId, riga: r }: { preventivoId: number; riga?: Riga }) => (
  <FinestraModulo
    titolo={r ? "Modifica voce personalizzata" : "Nuova voce personalizzata"}
    sotto="Per quello che non è in catalogo"
    bottone={r ? "Modifica" : "+ Voce personalizzata"}
    nomeAccessibile={r && `Modifica ${r.descrizione}`}
    classe={r ? "collegamento" : "btn"}
    azione={r ? modificaVocePersonalizzata : aggiungiVocePersonalizzata}
    dati={{ id: preventivoId, ...(r && { rigaId: r.id, aggiornatoIl: r.aggiornatoIl.toISOString() }) }}
    invia={r ? "Salva modifiche" : "Aggiungi voce"}
  >
    <div className="sez">
      <Segmenti
        etichetta="Genere"
        name="genere"
        valore={r?.servizio ? "servizio" : "prodotto"}
        voci={[
          { valore: "prodotto", testo: "Prodotto" },
          { valore: "servizio", testo: "Servizio" },
        ]}
      />
      <p className="small mut" style={{ margin: "6px 0 14px" }}>
        Un prodotto va procurato a parte, perché non è in magazzino, e viaggia con il DDT. Un servizio no.
      </p>
      <Campo etichetta="Descrizione *" aiuto="Il cliente la legge così sul preventivo">
        <input className="in forte" name="descrizione" required maxLength={300} autoFocus defaultValue={r?.descrizione} placeholder="Es. Cablaggio di rete in ufficio" />
      </Campo>
    </div>
    <Sezione titolo="Prezzo">
      <Campo etichetta="Prezzo unitario € *" aiuto="IVA esclusa">
        <input className="in" type="number" name="prezzo" min="0" step="0.01" required defaultValue={r?.prezzo} />
      </Campo>
      <Campo etichetta="Costo unitario € *" aiuto="Serve per il margine: il cliente non lo vede">
        <input className="in" type="number" name="costo" min="0" step="0.01" required defaultValue={r?.costo} />
      </Campo>
      <Campo etichetta="Quantità *">
        <input className="in" type="number" name="qty" min="1" max="9999" required defaultValue={r?.qty ?? 1} />
      </Campo>
      <Campo etichetta="Sconto %">
        <input className="in" type="number" name="sconto" min="0" max="50" step="0.5" required defaultValue={r?.sconto ?? 0} />
      </Campo>
    </Sezione>
  </FinestraModulo>
);
