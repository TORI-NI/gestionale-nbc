import type { articoli } from "@/db/schema";
import { CATEGORIE_MAGAZZINO } from "@/lib/dominio";
import { impostaArticoloAttivo, modificaArticolo } from "@/server/operativo";
import { FinestraModulo } from "./azioni";
import { Campo, Scelta } from "./ui";

type Articolo = typeof articoli.$inferSelect;

/** Correzione dei dati di un articolo: il codice e la giacenza non si cambiano da qui. */
export const ModificaArticolo = ({ a }: { a: Articolo }) => (
  <FinestraModulo titolo={`Modifica · ${a.codice}`} bottone="Modifica" nomeAccessibile={`Modifica ${a.nome}`} azione={modificaArticolo} dati={{ codice: a.codice }} invia="Salva modifiche">
    <p className="nota">Il codice non si cambia perché lo usano preventivi, ordini e movimenti. La giacenza si corregge con i movimenti.</p>
    <div className="grid g2">
      <Campo etichetta="Nome *">
        <input className="in" name="nome" required maxLength={200} defaultValue={a.nome} />
      </Campo>
      <Campo etichetta="Categoria">
        <Scelta name="tipo" voci={CATEGORIE_MAGAZZINO} defaultValue={a.tipo} />
      </Campo>
      <Campo etichetta="Costo acquisto €">
        <input className="in" type="number" name="costo" min="0" step="0.01" required defaultValue={a.costo} />
      </Campo>
      <Campo etichetta="Prezzo vendita €">
        <input className="in" type="number" name="prezzo" min="0" step="0.01" required defaultValue={a.prezzo} />
      </Campo>
      <Campo etichetta="Soglia minima avviso">
        <input className="in" type="number" name="soglia" min="0" required defaultValue={a.soglia} />
      </Campo>
    </div>
  </FinestraModulo>
);

/** Disattiva (con conferma) o riattiva un articolo: non si cancella mai, resta nello storico. */
export const AttivaArticolo = ({ codice, nome, attivo }: { codice: string; nome: string; attivo: boolean }) =>
  attivo ? (
    <FinestraModulo titolo={`Disattivare ${nome}?`} bottone="Disattiva" nomeAccessibile={`Disattiva ${nome}`} azione={impostaArticoloAttivo} dati={{ codice, attivo: "false" }} invia="Sì, disattiva">
      <p>
        L&apos;articolo sparisce dall&apos;inventario e dai nuovi preventivi. Ordini, preventivi e movimenti già registrati restano visibili. Si può riattivare in qualsiasi momento con «Mostra disattivati».
      </p>
    </FinestraModulo>
  ) : (
    <FinestraModulo titolo={`Riattivare ${nome}?`} bottone="Riattiva" nomeAccessibile={`Riattiva ${nome}`} classe="btn sm" azione={impostaArticoloAttivo} dati={{ codice, attivo: "true" }} invia="Riattiva">
      <p>L&apos;articolo torna in inventario e si può di nuovo aggiungere ai preventivi.</p>
    </FinestraModulo>
  );
