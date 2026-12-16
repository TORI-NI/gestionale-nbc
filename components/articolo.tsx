import type { articoli } from "@/db/schema";
import { CATEGORIE_MAGAZZINO } from "@/lib/dominio";
import { creaArticolo, modificaArticolo } from "@/server/operativo";
import { FinestraModulo } from "./azioni";
import { ScansioneFotocamera } from "./fotocamera";
import { Campo, Scelta, Sezione } from "./ui";

type Articolo = typeof articoli.$inferSelect;

/** Campi di un articolo, uguali per crearlo e per modificarlo: prima cos'è, poi quanto vale, poi come si tiene in magazzino. */
const CampiArticolo = ({ a, ean = "" }: { a?: Articolo; ean?: string }) => (
  <>
    <Sezione titolo="Articolo">
      <Campo etichetta="Nome *" largo>
        <input className="in forte" name="nome" required maxLength={200} defaultValue={a?.nome} placeholder='Es. Monitor 32" 4K' />
      </Campo>
      <Campo etichetta={a ? "Codice" : "Codice *"} aiuto={a ? "Non si cambia: lo usano preventivi, ordini e movimenti" : "Non si potrà cambiare"}>
        {a ? <input className="in" readOnly value={a.codice} /> : <input className="in" name="codice" required placeholder="Es. MON-32U" />}
      </Campo>
      <Campo etichetta="Categoria">
        <Scelta name="tipo" voci={CATEGORIE_MAGAZZINO} defaultValue={a?.tipo} />
      </Campo>
    </Sezione>
    <Sezione titolo="Prezzi" nota="IVA esclusa">
      <Campo etichetta="Prezzo di vendita € *">
        <input className="in" type="number" name="prezzo" min="0" step="0.01" required defaultValue={a?.prezzo} />
      </Campo>
      <Campo etichetta="Costo di acquisto € *">
        <input className="in" type="number" name="costo" min="0" step="0.01" required defaultValue={a?.costo} />
      </Campo>
    </Sezione>
    <Sezione titolo="Magazzino" nota={a && "La giacenza si corregge con «Aggiorna giacenza»"} dopo>
      {!a && (
        <Campo etichetta="Quantità iniziale">
          <input className="in" type="number" name="qty" min="0" defaultValue="0" required />
        </Campo>
      )}
      <Campo etichetta="Soglia minima" aiuto="Arrivati a questa quantità parte l'avviso">
        <input className="in" type="number" name="soglia" min="0" defaultValue={a?.soglia ?? 2} required />
      </Campo>
      <Campo etichetta="Codice a barre (EAN)" aiuto="Facoltativo: 8 o 13 cifre, come sulla scatola" largo={!a}>
        <input className="in" name="ean" inputMode="numeric" maxLength={20} placeholder="Es. 8001234567897" defaultValue={a ? (a.ean ?? "") : ean} />
      </Campo>
    </Sezione>
  </>
);

/** Correzione dei dati di un articolo: il codice e la giacenza non si cambiano da qui. */
export const ModificaArticolo = ({ a, classe }: { a: Articolo; classe?: string }) => (
  <FinestraModulo titolo="Modifica articolo" sotto={`${a.codice} · ${a.nome}`} bottone="Modifica" nomeAccessibile={`Modifica ${a.nome}`} classe={classe} azione={modificaArticolo} dati={{ codice: a.codice, aggiornatoIl: a.aggiornatoIl.toISOString() }} invia="Salva modifiche">
    <CampiArticolo a={a} />
  </FinestraModulo>
);

/** Modulo «Nuovo articolo»; dalla scansione di un codice sconosciuto arriva con l'EAN già scritto. */
export const NuovoArticolo = ({ ean = "", bottone = "+ Nuovo articolo" }: { ean?: string; bottone?: string }) => (
  <FinestraModulo titolo="Nuovo articolo" sotto={ean ? `Codice a barre ${ean}, letto dallo scanner` : "Entra in catalogo e si può subito mettere nei preventivi"} bottone={bottone} classe="btn pri" azione={creaArticolo} invia="Salva articolo">
    <CampiArticolo ean={ean} />
  </FinestraModulo>
);

/** Campo per il lettore USB di codici a barre: scrive il codice e preme Invio, come una tastiera. Dal telefono c'è anche la fotocamera (#101). */
export const Scansiona = () => (
  <form method="get" action="/inventario/scansiona" role="search" aria-label="Scansiona un codice a barre" className="row" style={{ gap: 6 }}>
    <input className="in" name="ean" autoFocus autoComplete="off" maxLength={40} placeholder="Scansiona codice a barre…" aria-label="Codice a barre o codice articolo" style={{ width: 230 }} />
    <button type="submit" className="btn">
      Apri
    </button>
    <ScansioneFotocamera />
  </form>
);
