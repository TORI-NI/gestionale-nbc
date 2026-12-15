import type { articoli } from "@/db/schema";
import { CATEGORIE_MAGAZZINO } from "@/lib/dominio";
import { creaArticolo, impostaArticoloAttivo, modificaArticolo } from "@/server/operativo";
import { FinestraModulo } from "./azioni";
import { Campo, Scelta } from "./ui";

type Articolo = typeof articoli.$inferSelect;

/** Correzione dei dati di un articolo: il codice e la giacenza non si cambiano da qui. */
export const ModificaArticolo = ({ a }: { a: Articolo }) => (
  <FinestraModulo titolo={`Modifica · ${a.codice}`} bottone="Modifica" nomeAccessibile={`Modifica ${a.nome}`} azione={modificaArticolo} dati={{ codice: a.codice, aggiornatoIl: a.aggiornatoIl.toISOString() }} invia="Salva modifiche">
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
      <Campo etichetta="Codice a barre (EAN)" aiuto="Facoltativo: 8 o 13 cifre, come sulla scatola">
        <input className="in" name="ean" inputMode="numeric" maxLength={20} placeholder="Es. 8001234567897" defaultValue={a.ean ?? ""} />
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

/** Modulo «Nuovo articolo»; dalla scansione di un codice sconosciuto arriva con l'EAN già scritto. */
export const NuovoArticolo = ({ ean = "", bottone = "+ Nuovo articolo" }: { ean?: string; bottone?: string }) => (
  <FinestraModulo titolo="Nuovo articolo magazzino" bottone={bottone} classe="btn pri" azione={creaArticolo} invia="Salva">
    <div className="grid g2">
      <Campo etichetta="Codice *">
        <input className="in" name="codice" required placeholder="Es. MON-32U" />
      </Campo>
      <Campo etichetta="Nome *">
        <input className="in" name="nome" required placeholder='Es. Monitor 32" 4K' />
      </Campo>
      <Campo etichetta="Categoria">
        <Scelta name="tipo" voci={CATEGORIE_MAGAZZINO} />
      </Campo>
      <Campo etichetta="Costo acquisto €">
        <input className="in" type="number" name="costo" min="0" step="0.01" required />
      </Campo>
      <Campo etichetta="Prezzo vendita €">
        <input className="in" type="number" name="prezzo" min="0" step="0.01" required />
      </Campo>
      <Campo etichetta="Quantità iniziale">
        <input className="in" type="number" name="qty" min="0" defaultValue="0" required />
      </Campo>
      <Campo etichetta="Soglia minima avviso">
        <input className="in" type="number" name="soglia" min="0" defaultValue="2" required />
      </Campo>
      <Campo etichetta="Codice a barre (EAN)" aiuto="Facoltativo: 8 o 13 cifre, come sulla scatola">
        <input className="in" name="ean" inputMode="numeric" maxLength={20} placeholder="Es. 8001234567897" defaultValue={ean} />
      </Campo>
    </div>
  </FinestraModulo>
);

/** Campo per il lettore USB di codici a barre: scrive il codice e preme Invio, come una tastiera. */
export const Scansiona = () => (
  <form method="get" action="/inventario/scansiona" role="search" aria-label="Scansiona un codice a barre" className="row" style={{ gap: 6 }}>
    <input className="in" name="ean" autoFocus autoComplete="off" maxLength={40} placeholder="Scansiona codice a barre…" aria-label="Codice a barre o codice articolo" style={{ width: 230 }} />
    <button type="submit" className="btn">
      Apri
    </button>
  </form>
);
