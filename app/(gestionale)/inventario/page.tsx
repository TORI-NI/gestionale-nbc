import { and, asc, desc, eq, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import Link from "next/link";
import { FinestraModulo, Pulsante } from "@/components/azioni";
import { CaricaBolla } from "@/components/bolla";
import { QuantitaRapida } from "@/components/quantita";
import { Campo, Scelta, Schede, Stato, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { articoli, ddt, movimenti, richiesteAcquisto, staff } from "@/db/schema";
import { CATEGORIE_MAGAZZINO, RUOLI_ACQUISTO, type Ruolo, passoAcquisto } from "@/lib/dominio";
import { euro, giorno, istante } from "@/lib/formato";
import { type Persona, richiediPersona } from "@/lib/sessione";
import { decidiAcquisto, richiediAcquisto, segnaArrivato, segnaOrdinata } from "@/server/acquisti";
import { creaArticolo, rettificaGiacenza } from "@/server/operativo";
import { AttivaArticolo } from "@/components/articolo";

export const metadata: Metadata = { title: "Inventario & DDT" };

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

/* ---------- Ricerca e filtri delle giacenze (issue #23) ---------- */

type Filtri = { q: string; cat: string; scorta: boolean; disattivati: boolean };

function leggiFiltri(p: { q?: string; cat?: string; scorta?: string; disattivati?: string }): Filtri {
  const q = (p.q ?? "").trim().slice(0, 60);
  const cat = (CATEGORIE_MAGAZZINO as readonly string[]).includes(p.cat ?? "") ? (p.cat as string) : "";
  return { q, cat, scorta: p.scorta === "1", disattivati: p.disattivati === "1" };
}

function BarraFiltri({ filtri, mostrati, totale }: { filtri: Filtri; mostrati: number; totale: number }) {
  const attivi = filtri.q !== "" || filtri.cat !== "" || filtri.scorta || filtri.disattivati;
  return (
    <form method="get" action="/inventario" role="search" aria-label="Cerca negli articoli" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", margin: "0 0 14px" }}>
      <input type="hidden" name="tab" value="giacenze" />
      <input
        className="in"
        type="search"
        name="q"
        defaultValue={filtri.q}
        maxLength={60}
        placeholder="Cerca per codice o nome (es. RTX, CPU-)"
        aria-label="Cerca per codice o nome"
        style={{ flex: "1 1 260px", minWidth: 200 }}
      />
      <select className="in" name="cat" defaultValue={filtri.cat} aria-label="Categoria" style={{ flex: "0 0 190px" }}>
        <option value="">Tutte le categorie</option>
        {CATEGORIE_MAGAZZINO.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </select>
      <label className="small" style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", cursor: "pointer" }}>
        <input type="checkbox" name="scorta" value="1" defaultChecked={filtri.scorta} /> Solo sotto scorta
      </label>
      <label className="small" style={{ display: "inline-flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", cursor: "pointer" }}>
        <input type="checkbox" name="disattivati" value="1" defaultChecked={filtri.disattivati} /> Mostra disattivati
      </label>
      <button type="submit" className="btn sm pri">
        Filtra
      </button>
      {attivi && (
        <a className="btn sm" href="/inventario?tab=giacenze">
          Rimuovi filtri
        </a>
      )}
      <span className="small mut" aria-live="polite" style={{ marginLeft: "auto", whiteSpace: "nowrap" }}>
        Mostrati {mostrati} di {totale} articoli
      </span>
    </form>
  );
}

async function Giacenze({ modifica, filtri }: { modifica: boolean; filtri: Filtri }) {
  const visibili = filtri.disattivati ? ne(articoli.tipo, "Servizio") : and(ne(articoli.tipo, "Servizio"), eq(articoli.attivo, true));
  const tutti = await db().select().from(articoli).where(visibili).orderBy(asc(articoli.tipo), asc(articoli.nome));
  // Il magazzino ha poche centinaia di articoli: filtrarli qui è semplice e veloce.
  const cerca = filtri.q.toLocaleLowerCase("it");
  const elenco = tutti.filter(
    (a) =>
      (cerca === "" || a.codice.toLocaleLowerCase("it").includes(cerca) || a.nome.toLocaleLowerCase("it").includes(cerca)) &&
      (filtri.cat === "" || a.tipo === filtri.cat) &&
      (!filtri.scorta || a.qty <= a.soglia),
  );
  const colonne = modifica ? 6 : 5;
  return (
    <>
    <BarraFiltri filtri={filtri} mostrati={elenco.length} totale={tutti.length} />
    <Tabella colonne={["Codice", "Articolo", "Categoria", { testo: "Prezzo", n: true }, { testo: "Disponibili", n: true }, ...(modifica ? [{ testo: "Azioni", n: true as const }] : [])]}>
      {elenco.length === 0 && (
        <tr>
          <td colSpan={colonne} className="empty">
            {tutti.length === 0 ? "Nessun articolo in magazzino." : "Nessun articolo trovato. Prova a cambiare la ricerca o rimuovi i filtri."}
          </td>
        </tr>
      )}
      {elenco.map((a) => (
        <tr key={a.codice}>
          <td className="small mut">{a.codice}</td>
          <td>
            <Link href={`/inventario/${encodeURIComponent(a.codice)}`}>
              <b>{a.nome}</b>
            </Link>
          </td>
          <td>
            <Tag>{a.tipo}</Tag> {!a.attivo && <Tag colore="red">Disattivato</Tag>}
          </td>
          <td className="n">{euro(a.prezzo)}</td>
          <td className="n">{a.qty <= a.soglia ? <Tag colore="red">{a.qty} pz (Sotto scorta)</Tag> : <Tag colore="grn">{a.qty} pz</Tag>}</td>
          {modifica && !a.attivo && (
            <td className="n">
              <AttivaArticolo codice={a.codice} nome={a.nome} attivo={false} />
            </td>
          )}
          {modifica && a.attivo && (
            <td className="n">
              <RichiediAcquisto codice={a.codice} nome={a.nome} suggerita={Math.max(1, a.soglia * 2 - a.qty)} urgente={a.qty <= a.soglia} />{" "}
              <Pulsante azione={rettificaGiacenza} dati={{ codice: a.codice, delta: -1 }} classe="btn sm">
                <span aria-label={`Togli un pezzo di ${a.nome}`}>−1</span>
              </Pulsante>{" "}
              <Pulsante azione={rettificaGiacenza} dati={{ codice: a.codice, delta: 1 }} classe="btn sm">
                <span aria-label={`Aggiungi un pezzo di ${a.nome}`}>+1</span>
              </Pulsante>
              <QuantitaRapida azione={rettificaGiacenza} codice={a.codice} nome={a.nome} />
            </td>
          )}
        </tr>
      ))}
    </Tabella>
    </>
  );
}

async function Movimenti() {
  const elenco = await db()
    .select({ id: movimenti.id, quando: movimenti.creatoIl, delta: movimenti.delta, causale: movimenti.causale, articolo: articoli.nome, codice: articoli.codice, chi: staff.nome })
    .from(movimenti)
    .innerJoin(articoli, eq(articoli.codice, movimenti.articoloCodice))
    .innerJoin(staff, eq(staff.id, movimenti.staffId))
    .orderBy(desc(movimenti.id))
    .limit(100);
  return (
    <Tabella colonne={["Quando", "Articolo", { testo: "Variazione", n: true }, "Causale", "Chi"]}>
      {elenco.length === 0 && (
        <tr>
          <td colSpan={5} className="empty">
            Nessun movimento registrato.
          </td>
        </tr>
      )}
      {elenco.map((m) => (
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

async function Acquisti({ io }: { io: Persona }) {
  const decisore = alias(staff, "decisore");
  const elenco = await db()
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
    .orderBy(sql`${richiesteAcquisto.stato} in ('Arrivata', 'Rifiutata')`, desc(richiesteAcquisto.id))
    .limit(200);
  return (
    <Tabella colonne={["Codice", "Articolo", { testo: "Quantità", n: true }, "Stato", "Richiesta da", "Note", ""]}>
      {elenco.length === 0 && (
        <tr>
          <td colSpan={7} className="empty">
            Nessuna richiesta di acquisto. Si crea dalla scheda «Giacenze magazzino».
          </td>
        </tr>
      )}
      {elenco.map((r) => (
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
  );
}

async function Documenti() {
  const elenco = await db().select().from(ddt).orderBy(desc(ddt.id));
  return (
    <Tabella colonne={["N. DDT", "Data", "Cliente / Destinazione", "Corriere & Tracking", ""]}>
      {elenco.map((d) => (
        <tr key={d.id}>
          <td>
            <b>{d.numero}</b>
          </td>
          <td>{giorno(d.data)}</td>
          <td>
            <b>{d.destinatario}</b>
            <div className="small mut">{d.indirizzo}</div>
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
  );
}

export default async function Inventario({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; cat?: string; scorta?: string; disattivati?: string }> }) {
  const io = await richiediPersona("/inventario");
  // l'Amministrazione entra in Inventario per approvare gli acquisti
  const parametri = await searchParams;
  const tab = parametri.tab ?? (io.ruolo === "amm" ? "acquisti" : "giacenze");
  const filtri = leggiFiltri(parametri);
  // chi gestisce il magazzino è anche chi chiede gli acquisti
  const modifica = (RUOLI_ACQUISTO.richiedi as readonly Ruolo[]).includes(io.ruolo);
  return (
    <>
      <Testata briciole="Inventario & DDT" titolo="Inventario, OCR & DDT">
        {modifica && (
          <>
            <CaricaBolla />
            <Link className="btn" href="/inventario/conteggio">
              Avvia inventario fisico
            </Link>
            <FinestraModulo titolo="Nuovo articolo magazzino" bottone="+ Nuovo articolo" classe="btn pri" azione={creaArticolo} invia="Salva">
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
              </div>
            </FinestraModulo>
          </>
        )}
      </Testata>
      <Schede
        base="/inventario"
        attiva={tab}
        voci={[
          ["giacenze", "Giacenze magazzino"],
          ["movimenti", "Movimenti"],
          ["acquisti", "Richieste di acquisto"],
          ["ddt", "Documenti di Trasporto (DDT)"],
        ]}
      />
      {tab === "ddt" ? (
        <Documenti />
      ) : tab === "movimenti" ? (
        <Movimenti />
      ) : tab === "acquisti" ? (
        <Acquisti io={io} />
      ) : (
        <Giacenze modifica={modifica} filtri={filtri} />
      )}
    </>
  );
}
