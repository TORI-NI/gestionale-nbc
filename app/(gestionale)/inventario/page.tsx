import { asc, desc, eq, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import { FinestraModulo, Pulsante } from "@/components/azioni";
import { CaricaBolla } from "@/components/bolla";
import { Archivia, AzioniArchivio, NotaArchivio, TagEliminazione } from "@/components/archivio";
import { type CampoFiltro, Filtri } from "@/components/filtri";
import { AggiornaGiacenza } from "@/components/giacenza";
import { Icona } from "@/components/icona";
import { Link } from "@/components/link";
import { Campo, Paginatore, Schede, Stato, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { articoli, ddt, richiesteAcquisto, staff } from "@/db/schema";
import { CATEGORIE_MAGAZZINO, MAGAZZINI, RUOLI_ACQUISTO, type Ruolo, passoAcquisto } from "@/lib/dominio";
import { euro, giorno, istante } from "@/lib/formato";
import { quanti, sfoglia, testoFiltro } from "@/lib/pagine";
import { decideEliminazioni } from "@/lib/permessi-archivio";
import { type Persona, richiediPersona } from "@/lib/sessione";
import { decidiAcquisto, richiediAcquisto, segnaArrivato, segnaOrdinata } from "@/server/acquisti";
import { articoliDi, contiene, elencoGiacenze, elencoMovimenti, ogniParola } from "@/server/elenchi";
import { eliminazioniAperte } from "@/server/eliminazioni";
import { IN_CATALOGO, fabbisogno, riepilogoMagazzino } from "@/server/magazzino";
import { generaDdtTrasferimento } from "@/server/trasferimenti";
import { ModificaArticolo, NuovoArticolo, Scansiona } from "@/components/articolo";

export const metadata: Metadata = { title: "Magazzino" };

const RichiediAcquisto = ({ codice, nome, suggerita, urgente }: { codice: string; nome: string; suggerita: number; urgente: boolean }) => (
  <FinestraModulo
    titolo={`Richiesta di acquisto · ${nome}`}
    bottone="Richiedi acquisto"
    nomeAccessibile={`Richiedi l'acquisto di ${nome}`}
    classe={urgente ? "btn sm pri" : "btn sm"}
    azione={richiediAcquisto}
    dati={{ codice }}
    invia="Invia per l'approvazione"
  >
    <p className="nota">La richiesta va al CEO e all&apos;Amministrazione per l&apos;approvazione.</p>
    <div className="grid g2">
      <Campo etichetta="Quantità da acquistare *">
        <input className="in" type="number" name="qty" min="1" max="9999" required defaultValue={suggerita} />
      </Campo>
      <Campo etichetta="Nota" aiuto="Es. fornitore preferito, ordine cliente in attesa">
        <input className="in" name="nota" maxLength={500} />
      </Campo>
    </div>
  </FinestraModulo>
);

/* ---------- Giacenze (issue #23) ---------- */

type Parametri = { tab?: string; q?: string; cat?: string; scorta?: string; archiviati?: string; pagina?: string };
const ARTICOLI = ["articolo", "articoli"] as const;

const FILTRI_GIACENZE: CampoFiltro[] = [
  { tipo: "cerca", nome: "q", etichetta: "Cerca per codice, nome o codice a barre" },
  { tipo: "scelta", nome: "cat", etichetta: "Categoria", voci: [{ valore: "", testo: "Tutte le categorie" }, ...CATEGORIE_MAGAZZINO.map((c) => ({ valore: c, testo: c }))] },
  { tipo: "spunta", nome: "scorta", etichetta: "Solo sotto scorta" },
  { tipo: "spunta", nome: "archiviati", etichetta: "Mostra archiviati" },
];

async function Giacenze({ modifica, parametri: p, decide }: { modifica: boolean; parametri: Parametri; decide: boolean }) {
  const q = testoFiltro(p.q);
  const cat = CATEGORIE_MAGAZZINO.find((c) => c === p.cat) ?? "";
  const scorta = p.scorta === "1";
  const archiviati = p.archiviati === "1";
  const valori = { q, cat, scorta: scorta ? "1" : "", archiviati: archiviati ? "1" : "" };
  const [elenco, eliminazioni] = await Promise.all([elencoGiacenze({ q, cat, scorta, archiviati }, p.pagina), eliminazioniAperte("Articolo")]);
  const colonne = modifica ? 6 : 5;
  return (
    <>
    <Filtri base="/inventario" fissi={{ tab: "giacenze" }} campi={FILTRI_GIACENZE} valori={valori} riassunto={quanti(elenco.totale, ARTICOLI)} />
    <Tabella colonne={["Codice", "Articolo", "Categoria", { testo: "Prezzo", n: true }, { testo: "Disponibili", n: true }, ...(modifica ? [{ testo: "Azioni", n: true as const }] : [])]}>
      {elenco.totale === 0 && (
        <tr>
          <td colSpan={colonne} className="empty">
            {Object.values(valori).some(Boolean) ? "Nessun articolo trovato. Prova a cambiare la ricerca o rimuovi i filtri." : "Nessun articolo in magazzino."}
          </td>
        </tr>
      )}
      {elenco.righe.map((a) => (
        <tr key={a.codice}>
          <td className="small mut">{a.codice}</td>
          <td>
            <Link href={`/inventario/${encodeURIComponent(a.codice)}`}>
              <b>{a.nome}</b>
            </Link>
            {!a.attivo && (
              <div className="small">
                <NotaArchivio motivo={a.motivoArchivio} il={a.archiviatoIl} da={a.archiviatoDa?.nome} />
              </div>
            )}
          </td>
          <td>
            <Tag>{a.tipo}</Tag> {!a.attivo && <Tag>Archiviato</Tag>} <TagEliminazione eliminazione={eliminazioni.get(a.codice)} />
          </td>
          <td className="n">{euro(a.prezzo)}</td>
          <td className="n">{a.qty <= a.soglia ? <Tag colore="red">{a.qty} pz (Sotto scorta)</Tag> : <Tag colore="grn">{a.qty} pz</Tag>}</td>
          {modifica && !a.attivo && (
            <td className="n">
              <AzioniArchivio tipo="Articolo" id={a.codice} nome={a.nome} decide={decide} eliminazione={eliminazioni.get(a.codice)} />
            </td>
          )}
          {modifica && a.attivo && (
            <td className="n">
              <RichiediAcquisto codice={a.codice} nome={a.nome} suggerita={Math.max(1, a.soglia * 2 - a.qty)} urgente={a.qty <= a.soglia} />{" "}
              <AggiornaGiacenza codice={a.codice} nome={a.nome} qty={a.qty} classe="btn sm" /> <ModificaArticolo a={a} classe="btn sm" />{" "}
              <Archivia tipo="Articolo" id={a.codice} nome={a.nome} classe="btn sm" />
            </td>
          )}
        </tr>
      ))}
    </Tabella>
    <Paginatore base="/inventario" parametri={{ tab: "giacenze", ...valori }} elenco={elenco} nomi={ARTICOLI} />
    </>
  );
}

/* ---------- Magazzini collegati al Centrale (#76) ---------- */

/** Un riquadro per magazzino con i numeri che servono; si apre sull'inventario completo. */
async function Magazzini() {
  const servono = await fabbisogno(db());
  const riepiloghi = await Promise.all(MAGAZZINI.map((m) => riepilogoMagazzino(db(), m.codice, servono.get(m.codice)!)));
  return (
    <div className="grid g3">
      {riepiloghi.map(({ magazzino: m, ...r }) => (
        <Link key={m.codice} className="card magazzino" href={`/inventario/magazzini/${m.codice}`}>
          <div className="kc2">
            <div className="kic t-blu">
              <Icona nome={m.collegatoA ? "truck" : "inventario"} />
            </div>
            <div>
              <h2>{m.nome}</h2>
              <div className="small mut">{m.indirizzo}</div>
            </div>
          </div>
          <dl>
            <div>
              <dt>Articoli</dt>
              <dd>{r.articoli}</dd>
            </div>
            <div>
              <dt>Pezzi</dt>
              <dd>{r.pezzi}</dd>
            </div>
            <div>
              <dt>Valore a costo</dt>
              <dd>{euro(r.valore)}</dd>
            </div>
          </dl>
          <div className="piede">
            {r.mancano > 0 ? <Tag colore="red">{r.mancano === 1 ? "Manca 1 pz" : `Mancano ${r.mancano} pz`} agli ordini</Tag> : r.servono > 0 ? <Tag colore="amb">{r.servono} pz impegnati negli ordini</Tag> : <Tag colore="grn">Nessun ordine in attesa</Tag>}
            <span>Vedi inventario →</span>
          </div>
        </Link>
      ))}
    </div>
  );
}

const cercaIn = (etichetta: string): CampoFiltro[] => [{ tipo: "cerca", nome: "q", etichetta }];

async function Movimenti({ q, pagina }: { q: string; pagina?: string }) {
  const elenco = await elencoMovimenti(q, pagina);
  const nomi = ["movimento", "movimenti"] as const;
  return (
    <>
    <Filtri base="/inventario" fissi={{ tab: "movimenti" }} campi={cercaIn("Cerca per articolo, causale o persona")} valori={{ q }} riassunto={quanti(elenco.totale, nomi)} />
    <Tabella colonne={["Quando", "Articolo", { testo: "Variazione", n: true }, "Causale", "Chi"]}>
      {elenco.totale === 0 && (
        <tr>
          <td colSpan={5} className="empty">
            {q ? "Nessun movimento trovato." : "Nessun movimento registrato."}
          </td>
        </tr>
      )}
      {elenco.righe.map((m) => (
        <tr key={m.id}>
          <td className="small mut">{istante(m.quando)}</td>
          <td>
            <Link href={`/inventario/${encodeURIComponent(m.codice)}`}>
              <b>{m.articolo}</b>
            </Link>
          </td>
          <td className={`n ${m.delta > 0 ? "ok-i" : "ko-i"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
          <td>{m.causale}</td>
          <td>{m.chi}</td>
        </tr>
      ))}
    </Tabella>
    <Paginatore base="/inventario" parametri={{ tab: "movimenti", q }} elenco={elenco} nomi={nomi} />
    </>
  );
}

function AzioneAcquisto({ id, codice, qty, passo }: { id: number; codice: string; qty: number; passo: ReturnType<typeof passoAcquisto> }) {
  if (passo === "decidi") {
    return (
      <>
        <Pulsante azione={decidiAcquisto} dati={{ id, esito: "Approvata" }} classe="btn sm ok">
          Approva
        </Pulsante>{" "}
        <FinestraModulo titolo={`Rifiuta ${codice}`} bottone="Rifiuta" classe="btn sm" azione={decidiAcquisto} dati={{ id, esito: "Rifiutata" }} invia="Rifiuta la richiesta">
          <Campo etichetta="Motivo del rifiuto *">
            <input className="in" name="motivo" required maxLength={500} />
          </Campo>
        </FinestraModulo>
      </>
    );
  }
  if (passo === "ordina") {
    return (
      <Pulsante azione={segnaOrdinata} dati={{ id }} classe="btn sm pri">
        Segna ordinata
      </Pulsante>
    );
  }
  if (passo === "arrivo") {
    return (
      <FinestraModulo titolo={`Arrivo merce · ${codice}`} bottone="Segna arrivato" classe="btn sm pri" azione={segnaArrivato} dati={{ id }} invia="Carica in magazzino">
        <p className="nota">I pezzi ricevuti si aggiungono alla giacenza e il movimento compare in «Movimenti».</p>
        <Campo etichetta="Quantità ricevuta *" aiuto={`Richiesti: ${qty} pz`}>
          <input className="in" type="number" name="qty" min="1" max="9999" required defaultValue={qty} />
        </Campo>
      </FinestraModulo>
    );
  }
  return null;
}

async function Acquisti({ io, q, pagina }: { io: Persona; q: string; pagina?: string }) {
  const decisore = alias(staff, "decisore");
  const nomi = ["richiesta", "richieste"] as const;
  const dove = ogniParola(q, (parola) => or(contiene(parola, richiesteAcquisto.codice, richiesteAcquisto.articoloCodice, richiesteAcquisto.nota), inArray(richiesteAcquisto.articoloCodice, articoliDi(parola))));
  const elenco = await sfoglia(pagina, db().$count(richiesteAcquisto, dove), (limite, salta) => db()
    .select({
      id: richiesteAcquisto.id,
      codice: richiesteAcquisto.codice,
      articolo: articoli.nome,
      qty: richiesteAcquisto.qty,
      qtyArrivata: richiesteAcquisto.qtyArrivata,
      nota: richiesteAcquisto.nota,
      motivo: richiesteAcquisto.motivo,
      stato: richiesteAcquisto.stato,
      chi: staff.nome,
      decisoDa: decisore.nome,
      quando: richiesteAcquisto.creatoIl,
    })
    .from(richiesteAcquisto)
    .innerJoin(articoli, eq(articoli.codice, richiesteAcquisto.articoloCodice))
    .innerJoin(staff, eq(staff.id, richiesteAcquisto.richiedenteId))
    .leftJoin(decisore, eq(decisore.id, richiesteAcquisto.decisoDaId))
    // prima quelle ancora da chiudere, poi le più recenti
    .where(dove)
    .orderBy(sql`${richiesteAcquisto.stato} in ('Arrivata', 'Rifiutata')`, desc(richiesteAcquisto.id))
    .limit(limite)
    .offset(salta));
  return (
    <>
    <Filtri base="/inventario" fissi={{ tab: "acquisti" }} campi={cercaIn("Cerca per codice, articolo o nota")} valori={{ q }} riassunto={quanti(elenco.totale, nomi)} />
    <Tabella colonne={["Codice", "Articolo", { testo: "Quantità", n: true }, "Stato", "Richiesta da", "Note", ""]}>
      {elenco.totale === 0 && (
        <tr>
          <td colSpan={7} className="empty">
            {q ? "Nessuna richiesta trovata." : "Nessuna richiesta di acquisto. Si crea dalla scheda «Giacenze magazzino»."}
          </td>
        </tr>
      )}
      {elenco.righe.map((r) => (
        <tr key={r.id}>
          <td>
            <b>{r.codice}</b>
          </td>
          <td>{r.articolo}</td>
          <td className="n">{r.qtyArrivata != null && r.qtyArrivata !== r.qty ? `${r.qtyArrivata} di ${r.qty}` : r.qty}</td>
          <td>
            <Stato valore={r.stato} />
          </td>
          <td className="small">
            {r.chi} · {istante(r.quando)}
          </td>
          <td className="small">
            {r.nota}
            {r.decisoDa && (
              <div className="mut">
                {r.stato === "Rifiutata" ? "Rifiutata" : "Approvata"} da {r.decisoDa}
                {r.motivo && `: ${r.motivo}`}
              </div>
            )}
          </td>
          <td className="n">
            <AzioneAcquisto id={r.id} codice={r.codice} qty={r.qty} passo={passoAcquisto(r.stato, io.ruolo)} />
          </td>
        </tr>
      ))}
    </Tabella>
    <Paginatore base="/inventario" parametri={{ tab: "acquisti", q }} elenco={elenco} nomi={nomi} />
    </>
  );
}

const NuovoTrasferimento = ({ articoli: elenco }: { articoli: { codice: string; nome: string }[] }) => (
  <FinestraModulo titolo="DDT di trasferimento a un negozio" bottone="Nuovo trasferimento" classe="btn sm pri" azione={generaDdtTrasferimento} invia="Genera DDT">
    <p className="nota">I pezzi partono dal Magazzino centrale. Con un ordine viaggiano tutti i suoi beni; senza ordine, l&apos;articolo scelto.</p>
    <div className="grid g2">
      <Campo etichetta="Negozio *">
        <select className="in" name="a" required>
          {MAGAZZINI.filter((m) => m.collegatoA).map((m) => (
            <option key={m.codice} value={m.codice}>
              {m.nome}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etichetta="Per l'ordine" aiuto="Es. OC-410: deve essere ancora da preparare">
        <input className="in" name="ordine" maxLength={20} />
      </Campo>
      <Campo etichetta="Articolo" aiuto="Solo senza ordine">
        <select className="in" name="codice">
          {elenco.map((a) => (
            <option key={a.codice} value={a.codice}>
              {a.nome} · {a.codice}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etichetta="Quantità" aiuto="Solo senza ordine">
        <input className="in" type="number" name="qty" min="1" max="9999" defaultValue={1} />
      </Campo>
      <Campo etichetta="Colli *">
        <input className="in" type="number" name="colli" min="1" max="999" required defaultValue={1} />
      </Campo>
      <Campo etichetta="Peso (kg)">
        <input className="in" type="number" name="peso" min="0" max="9999" step="0.01" defaultValue={0} />
      </Campo>
    </div>
  </FinestraModulo>
);

async function Documenti({ modifica, q, pagina }: { modifica: boolean; q: string; pagina?: string }) {
  const nomi = ["documento", "documenti"] as const;
  const dove = contiene(q, ddt.numero, ddt.destinatario, ddt.indirizzo, ddt.causale, ddt.tracking);
  const [elenco, beni] = await Promise.all([
    sfoglia(pagina, db().$count(ddt, dove), (limite, salta) => db().select().from(ddt).where(dove).orderBy(desc(ddt.id)).limit(limite).offset(salta)),
    modifica ? db().select({ codice: articoli.codice, nome: articoli.nome }).from(articoli).where(IN_CATALOGO).orderBy(asc(articoli.nome)) : [],
  ]);
  return (
    <>
      {modifica && (
        <div className="row" style={{ justifyContent: "flex-end", margin: "0 0 14px" }}>
          <NuovoTrasferimento articoli={beni} />
        </div>
      )}
      <Filtri base="/inventario" fissi={{ tab: "ddt" }} campi={cercaIn("Cerca per numero, destinatario o tracking")} valori={{ q }} riassunto={quanti(elenco.totale, nomi)} />
      <Tabella colonne={["N. DDT", "Data", "Cliente / Destinazione", "Corriere & Tracking", ""]}>
        {elenco.totale === 0 && (
          <tr>
            <td colSpan={5} className="empty">
              {q ? "Nessun documento trovato." : "Nessun documento di trasporto."}
            </td>
          </tr>
        )}
        {elenco.righe.map((d) => (
          <tr key={d.id}>
            <td>
              <b>{d.numero}</b>
            </td>
            <td>{giorno(d.data)}</td>
            <td>
              <b>{d.destinatario}</b>
              <div className="small mut">{d.indirizzo}</div>
              {d.causale !== "Vendita" && <div className="small">{d.causale}</div>}
            </td>
            <td className="small">
              {d.corriere ?? "Da assegnare"} · {d.tracking || "—"}
            </td>
            <td className="n">
              <a className="btn sm" href={`/stampa/ddt/${d.numero}`} target="_blank">
                Apri / Stampa PDF
              </a>
            </td>
          </tr>
        ))}
      </Tabella>
      <Paginatore base="/inventario" parametri={{ tab: "ddt", q }} elenco={elenco} nomi={nomi} />
    </>
  );
}

export default async function Inventario({ searchParams }: { searchParams: Promise<Parametri> }) {
  const io = await richiediPersona("/inventario");
  // l'Amministrazione entra in Inventario per approvare gli acquisti
  const parametri = await searchParams;
  const tab = parametri.tab ?? (io.ruolo === "amm" ? "acquisti" : "giacenze");
  const ricerca = { q: testoFiltro(parametri.q), pagina: parametri.pagina };
  // chi gestisce il magazzino è anche chi chiede gli acquisti
  const modifica = (RUOLI_ACQUISTO.richiedi as readonly Ruolo[]).includes(io.ruolo);
  return (
    <>
      <Testata sezione="/inventario" titolo="Magazzino">
        <Scansiona />
        {modifica && (
          <>
            <CaricaBolla />
            <Link className="btn" href="/inventario/conteggio">
              Avvia inventario fisico
            </Link>
            <NuovoArticolo />
          </>
        )}
      </Testata>
      <Schede
        base="/inventario"
        attiva={tab}
        voci={[
          ["giacenze", "Giacenze magazzino"],
          ["magazzini", "Magazzini"],
          ["movimenti", "Movimenti"],
          ["acquisti", "Richieste di acquisto"],
          ["ddt", "Documenti di Trasporto (DDT)"],
        ]}
      />
      {tab === "ddt" ? (
        <Documenti modifica={modifica} {...ricerca} />
      ) : tab === "magazzini" ? (
        <Magazzini />
      ) : tab === "movimenti" ? (
        <Movimenti {...ricerca} />
      ) : tab === "acquisti" ? (
        <Acquisti io={io} {...ricerca} />
      ) : (
        <Giacenze modifica={modifica} parametri={parametri} decide={decideEliminazioni(io.ruolo)} />
      )}
    </>
  );
}
