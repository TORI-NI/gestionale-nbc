import type { clienti } from "@/db/schema";
import { type ValutazioneCliente, statoCommerciale } from "@/lib/analisi";
import { OBBLIGATORI, completezza, datiMancanti, elencoMancanti, statoCliente } from "@/lib/cliente";
import { CANALE_NON_INDICATO, CANALI_CLIENTE } from "@/lib/dominio";
import { euro, giorno } from "@/lib/formato";
import { salvaAnagrafica, salvaDatiFiscali } from "@/server/commerciale";
import { FinestraModulo } from "./azioni";
import { Link } from "./link";
import { Campo, Scelta, Sezione, Stato, Tag } from "./ui";

type Cliente = typeof clienti.$inferSelect;

/** Avviso «anagrafica incompleta» nel preventivo (#39, #40); non mostra nulla se il cliente è completo. */
export function AnagraficaIncompleta({ cliente }: { cliente: Cliente }) {
  const mancanti = datiMancanti(cliente);
  if (!mancanti.length) return null;
  return (
    <div className="alert a-amb" role="status">
      {cliente.tipo === "Azienda" ? (
        <>
          <b>Anagrafica incompleta:</b> {elencoMancanti(mancanti)}. Il preventivo si può preparare, ma per confermarlo e inviarlo <Link href={`/clienti/${cliente.codice}`}>completa la scheda di {cliente.nome}</Link>.
        </>
      ) : (
        <>
          <b>Dati fiscali mancanti:</b> {elencoMancanti(mancanti)}. Il preventivo va avanti lo stesso, ma per la fattura <Link href={`/clienti/${cliente.codice}`}>completa la scheda di {cliente.nome}</Link>.
        </>
      )}
    </div>
  );
}

/** Etichetta colorata con lo stato del cliente (#64). */
export const StatoCliente = ({ cliente }: { cliente: Cliente }) => <Stato valore={statoCliente(cliente)} />;

function TagValutazione({ valutazione }: { valutazione?: ValutazioneCliente }) {
  const s = statoCommerciale(valutazione);
  return (
    <Tag colore={s.colore}>
      {s.testo}
      {s.punteggio !== undefined && ` · ${s.punteggio}%`}
    </Tag>
  );
}

/** #109: buono o cattivo cliente, con colore e percentuale; «Da completare» resta accanto se mancano dati. */
export function StatoCommerciale({ cliente, valutazione }: { cliente: Cliente; valutazione?: ValutazioneCliente }) {
  return (
    <>
      <TagValutazione valutazione={valutazione} />
      {datiMancanti(cliente).length > 0 && (
        <>
          {" "}
          <StatoCliente cliente={cliente} />
        </>
      )}
    </>
  );
}

/** #109: i numeri da cui nasce la valutazione, nella scheda del cliente. */
export function RiquadroValutazione({ valutazione: v }: { valutazione?: ValutazioneCliente }) {
  return (
    <div className="card">
      <h2>
        Valutazione <TagValutazione valutazione={v} />
      </h2>
      {!v?.inviati ? (
        <div className="small mut">Nessun preventivo inviato: la valutazione parte dal primo invio.</div>
      ) : (
        ([
          ["Preventivi a suo nome", `${v.preventivi} (${v.accettati} accettati, ${v.rifiutati} non accettati, ${v.aperti} aperti)`],
          ["Venduto", euro(v.venduto)],
          ["Giorni medi per decidere", v.giorniDecisione === null ? "—" : `${v.giorniDecisione.toLocaleString("it-IT")} giorni`],
          ["Ultimo acquisto", v.ultimoAcquisto ? giorno(v.ultimoAcquisto) : "—"],
        ] as const).map(([etichetta, valore]) => (
          <div key={etichetta} className="chk">
            {etichetta}: <span className="sp" />
            <b>{valore}</b>
          </div>
        ))
      )}
    </div>
  );
}

/** #64: barra con i soli dati obbligatori che mancano; sparisce quando il cliente è completo. */
export function BarraCompletezza({ cliente }: { cliente: Cliente }) {
  const mancanti = datiMancanti(cliente);
  if (!mancanti.length || cliente.archiviatoIl) return null;
  const percentuale = completezza(cliente);
  return (
    <div className="alert a-amb" role="status" style={{ display: "block" }}>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <span>
          <b>Cliente da completare:</b> {elencoMancanti(mancanti)}.
        </span>
        <b>{percentuale}%</b>
      </div>
      <div className="bar" role="progressbar" aria-label="Dati obbligatori presenti" aria-valuenow={percentuale} aria-valuemin={0} aria-valuemax={100}>
        <b style={{ width: `${percentuale}%` }} />
      </div>
      <div className="small" style={{ marginTop: 6 }}>
        Finché mancano questi dati non si possono confermare né inviare preventivi. Completali con «Modifica»: il cliente diventerà «Attivo».
      </div>
    </div>
  );
}

/** Un dato del cliente da leggere; se è obbligatorio e manca, si vede. */
export const Dato = ({ cliente, campo, href }: { cliente: Cliente; campo: (typeof OBBLIGATORI)[number]["campo"] | "email"; href?: string }) => {
  const valore = cliente[campo];
  const obbligatorio = OBBLIGATORI.some((o) => o.campo === campo && (!o.per || o.per === cliente.tipo));
  if (!valore) return obbligatorio ? <Tag colore="amb">Da completare</Tag> : <span className="mut">—</span>;
  return href ? <a href={href}>{valore}</a> : valore;
};

const versione = (c: Cliente) => ({ id: c.id, aggiornatoIl: c.aggiornatoIl.toISOString() });
const conAsterisco = (c: Cliente, tipo: Cliente["tipo"], testo: string) => (c.tipo === tipo ? `${testo} *` : testo);

export const ModificaAnagrafica = ({ c }: { c: Cliente }) => (
  <FinestraModulo titolo="Modifica anagrafica" sotto={`${c.codice} · ${c.nome}`} bottone="Modifica" nomeAccessibile={`Modifica l'anagrafica di ${c.nome}`} classe="btn sm" azione={salvaAnagrafica} dati={versione(c)} invia="Salva anagrafica">
    <Sezione titolo="Cliente">
      <Campo etichetta="Ragione sociale / Nome *" largo>
        <input className="in forte" name="nome" defaultValue={c.nome} required />
      </Campo>
      <Campo etichetta="Canale di provenienza">
        <Scelta name="canale" voci={c.canale === CANALE_NON_INDICATO ? [CANALE_NON_INDICATO, ...CANALI_CLIENTE] : CANALI_CLIENTE} defaultValue={c.canale} />
      </Campo>
    </Sezione>
    <Sezione titolo="Contatti">
      <Campo etichetta="Telefono *">
        <input className="in" name="telefono" defaultValue={c.telefono} />
      </Campo>
      <Campo etichetta="Email *" aiuto="Qui arrivano i preventivi">
        <input className="in" type="email" name="email" defaultValue={c.email} required />
      </Campo>
      <Campo etichetta="Indirizzo di consegna *" largo>
        <input className="in" name="indirizzo" defaultValue={c.indirizzo} />
      </Campo>
    </Sezione>
  </FinestraModulo>
);

export const ModificaDatiFiscali = ({ c }: { c: Cliente }) => (
  <FinestraModulo titolo="Modifica dati fiscali" sotto={`${c.codice} · ${c.nome}`} bottone="Modifica" nomeAccessibile={`Modifica i dati fiscali di ${c.nome}`} classe="btn sm" azione={salvaDatiFiscali} dati={versione(c)} invia="Salva dati fiscali">
    <Sezione titolo="Fatturazione" nota={c.tipo === "Azienda" ? "Per un'azienda servono partita IVA e SDI o PEC" : "Per un privato serve il codice fiscale"}>
      <Campo etichetta={conAsterisco(c, "Azienda", "Partita IVA")}>
        <input className="in" name="piva" inputMode="numeric" defaultValue={c.piva} />
      </Campo>
      <Campo etichetta={conAsterisco(c, "Privato", "Codice fiscale")}>
        <input className="in" name="codiceFiscale" style={{ textTransform: "uppercase" }} defaultValue={c.codiceFiscale} />
      </Campo>
      <Campo etichetta={conAsterisco(c, "Azienda", "Codice SDI / PEC")} largo>
        <input className="in" name="sdi" defaultValue={c.sdi} />
      </Campo>
    </Sezione>
  </FinestraModulo>
);
