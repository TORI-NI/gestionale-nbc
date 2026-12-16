import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { Metadata } from "next";
import Link from "next/link";
import { FinestraModulo, Pulsante } from "@/components/azioni";
import { CaricaBolla } from "@/components/bolla";
import { AzioniArchivio, NotaArchivio, TagEliminazione } from "@/components/archivio";
import { AggiornaGiacenza } from "@/components/giacenza";
import { Campo, Schede, Stato, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { articoli, ddt, movimenti, ordineRighe, ordini, richiesteAcquisto, staff } from "@/db/schema";
import { CATEGORIE_MAGAZZINO, CENTRALE, MAGAZZINI, RUOLI_ACQUISTO, type Ruolo, passoAcquisto } from "@/lib/dominio";
import { euro, giorno, istante } from "@/lib/formato";
import { statoMagazzino } from "@/lib/magazzini";
import { decideEliminazioni } from "@/lib/permessi-archivio";
import { type Persona, richiediPersona } from "@/lib/sessione";
import { decidiAcquisto, richiediAcquisto, segnaArrivato, segnaOrdinata } from "@/server/acquisti";
import { giacenzeMagazzini, magazziniOrdini } from "@/server/magazzino";
import { eliminazioniAperte } from "@/server/eliminazioni";
import { generaDdtTrasferimento, trasferisciPezzi } from "@/server/trasferimenti";
import { NuovoArticolo, Scansiona } from "@/components/articolo";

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

type Filtri = { q: string; cat: string; scorta: boolean; archiviati: boolean };

function leggiFiltri(p: { q?: string; cat?: string; scorta?: string; archiviati?: string }): Filtri {
  const q = (p.q ?? "").trim().slice(0, 60);
  const cat = (CATEGORIE_MAGAZZINO as readonly string[]).includes(p.cat ?? "") ? (p.cat as string) : "";
  return { q, cat, scorta: p.scorta === "1", archiviati: p.archiviati === "1" };
}

function BarraFiltri({ filtri, mostrati, totale }: { filtri: Filtri; mostrati: number; totale: number }) {
  const attivi = filtri.q !== "" || filtri.cat !== "" || filtri.scorta || filtri.archiviati;
  return (
    <form method="get" action="/inventario" role="search" aria-label="Cerca negli articoli" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", margin: "0 0 14px" }}>
      <input type="hidden" name="tab" value="giacenze" />
      <input
        className="in"
        type="search"
        name="q"
        defaultValue={filtri.q}
        maxLength={60}
        placeholder="Cerca per codice, nome o EAN (es. RTX, CPU-)"
        aria-label="Cerca per codice, nome o codice a barre"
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
        <input type="checkbox" name="archiviati" value="1" defaultChecked={filtri.archiviati} /> Mostra archiviati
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

async function Giacenze({ modifica, filtri, decide }: { modifica: boolean; filtri: Filtri; decide: boolean }) {
  const visibili = filtri.archiviati ? ne(articoli.tipo, "Servizio") : and(ne(articoli.tipo, "Servizio"), eq(articoli.attivo, true));
  const [tutti, eliminazioni] = await Promise.all([
    db().query.articoli.findMany({ where: visibili, with: { archiviatoDa: { columns: { nome: true } } }, orderBy: [asc(articoli.tipo), asc(articoli.nome)] }),
    eliminazioniAperte("Articolo"),
  ]);
  // Il magazzino ha poche centinaia di articoli: filtrarli qui è semplice e veloce.
  const cerca = filtri.q.toLocaleLowerCase("it");
  const elenco = tutti.filter(
    (a) =>
      (cerca === "" || a.codice.toLocaleLowerCase("it").includes(cerca) || a.nome.toLocaleLowerCase("it").includes(cerca) || (a.ean ?? "").includes(cerca)) &&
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
              <AggiornaGiacenza codice={a.codice} nome={a.nome} qty={a.qty} classe="btn sm" />
            </td>
          )}
        </tr>
      ))}
    </Tabella>
    </>
  );
}

/* ---------- Magazzini collegati al Centrale (#76) ---------- */

const Trasferisci = ({ articoli: elenco }: { articoli: { codice: string; nome: string }[] }) => (
  <FinestraModulo titolo="Trasferisci pezzi tra magazzini" bottone="Trasferisci" classe="btn sm pri" azione={trasferisciPezzi} invia="Trasferisci">
    <p className="nota">Il totale non cambia: i pezzi escono da un magazzino ed entrano nell&apos;altro. Con un ordine, il prelievo per l&apos;assemblaggio avverrà nel magazzino di arrivo.</p>
    <div className="grid g2">
      <Campo etichetta="Articolo *">
        <select className="in" name="codice" required>
          {elenco.map((a) => (
            <option key={a.codice} value={a.codice}>
              {a.nome} · {a.codice}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etichetta="Quantità *">
        <input className="in" type="number" name="qty" min="1" max="9999" required defaultValue={1} />
      </Campo>
      <Campo etichetta="Da *">
        <select className="in" name="da" required defaultValue={CENTRALE}>
          {MAGAZZINI.map((m) => (
            <option key={m.codice} value={m.codice}>
              {m.nome}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etichetta="A *">
        <select className="in" name="a" required defaultValue={MAGAZZINI[1].codice}>
          {MAGAZZINI.map((m) => (
            <option key={m.codice} value={m.codice}>
              {m.nome}
            </option>
          ))}
        </select>
      </Campo>
      <Campo etichetta="Per l'ordine" aiuto="Facoltativo, es. OC-410: deve essere ancora da preparare">
        <input className="in" name="ordine" maxLength={20} />
      </Campo>
    </div>
  </FinestraModulo>
);

async function Magazzini({ modifica, mag, mancanti }: { modifica: boolean; mag: string; mancanti: boolean }) {
  const elenco = await db()
    .select({ codice: articoli.codice, nome: articoli.nome })
    .from(articoli)
    .where(and(ne(articoli.tipo, "Servizio"), eq(articoli.attivo, true)))
    .orderBy(asc(articoli.tipo), asc(articoli.nome));
  // pezzi che servono agli ordini ancora da preparare, nel magazzino di ciascun ordine
  const daPreparare = await db()
    .select({ ordineId: ordineRighe.ordineId, codice: ordineRighe.articoloCodice, qty: ordineRighe.qty })
    .from(ordineRighe)
    .innerJoin(ordini, eq(ordini.id, ordineRighe.ordineId))
    .where(isNull(ordini.prelevatoIl));
  const [giacenze, dove] = await Promise.all([giacenzeMagazzini(db(), elenco.map((a) => a.codice)), magazziniOrdini(db(), [...new Set(daPreparare.map((r) => r.ordineId))])]);
  const servono = (codice: string, m: string) => daPreparare.filter((r) => r.codice === codice && (dove.get(r.ordineId) ?? CENTRALE) === m).reduce((n, r) => n + r.qty, 0);
  const colonne = MAGAZZINI.filter((m) => !mag || m.codice === mag);
  const righe = elenco
    .map((a) => ({ ...a, celle: colonne.map((m) => ({ m, qty: giacenze.get(a.codice)?.get(m.codice) ?? 0, servono: servono(a.codice, m.codice) })) }))
    .filter((a) => !mancanti || a.celle.some((c) => c.servono > c.qty));
  return (
    <>
      <form method="get" action="/inventario" style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", margin: "0 0 14px" }}>
        <input type="hidden" name="tab" value="magazzini" />
        <select className="in" name="mag" defaultValue={mag} aria-label="Magazzino" style={{ flex: "0 0 220px" }}>
          <option value="">Tutti i magazzini</option>
          {MAGAZZINI.map((m) => (
            <option key={m.codice} value={m.codice}>
              {m.nome}
            </option>
          ))}
        </select>
        <label className="small" style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
          <input type="checkbox" name="mancanti" value="1" defaultChecked={mancanti} /> Solo mancanti
        </label>
        <button type="submit" className="btn sm pri">
          Filtra
        </button>
        <span style={{ marginLeft: "auto" }}>{modifica && <Trasferisci articoli={elenco} />}</span>
      </form>
      <Tabella colonne={["Articolo", ...colonne.map((m) => (m.collegatoA ? `${m.nome} → ${MAGAZZINI.find((c) => c.codice === m.collegatoA)?.nome}` : m.nome))]}>
        {righe.length === 0 && (
          <tr>
            <td colSpan={colonne.length + 1} className="empty">
              {mancanti ? "Nessun pezzo mancante." : "Nessun articolo in magazzino."}
            </td>
          </tr>
        )}
        {righe.map((a) => (
          <tr key={a.codice}>
            <td>
              <Link href={`/inventario/${encodeURIComponent(a.codice)}`}>
                <b>{a.nome}</b>
              </Link>
              <div className="small mut">{a.codice}</div>
            </td>
            {a.celle.map(({ m, qty, servono }) => {
              const s = statoMagazzino(qty, servono);
              return (
                <td key={m.codice}>
                  <Tag colore={s.colore}>
                    {qty} pz · {s.stato}
                  </Tag>
                  {servono > 0 && <div className="small mut">servono {servono} pz agli ordini da preparare</div>}
                </td>
              );
            })}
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

async function Documenti({ modifica }: { modifica: boolean }) {
  const [elenco, beni] = await Promise.all([
    db().select().from(ddt).orderBy(desc(ddt.id)),
    modifica ? db().select({ codice: articoli.codice, nome: articoli.nome }).from(articoli).where(and(ne(articoli.tipo, "Servizio"), eq(articoli.attivo, true))).orderBy(asc(articoli.nome)) : [],
  ]);
  return (
    <>
      {modifica && (
        <div className="row" style={{ justifyContent: "flex-end", margin: "0 0 14px" }}>
          <NuovoTrasferimento articoli={beni} />
        </div>
      )}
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
    </>
  );
}

export default async function Inventario({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; cat?: string; scorta?: string; archiviati?: string; mag?: string; mancanti?: string }> }) {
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
        <Documenti modifica={modifica} />
      ) : tab === "magazzini" ? (
        <Magazzini modifica={modifica} mag={MAGAZZINI.some((m) => m.codice === parametri.mag) ? parametri.mag! : ""} mancanti={parametri.mancanti === "1"} />
      ) : tab === "movimenti" ? (
        <Movimenti />
      ) : tab === "acquisti" ? (
        <Acquisti io={io} />
      ) : (
        <Giacenze modifica={modifica} filtri={filtri} decide={decideEliminazioni(io.ruolo)} />
      )}
    </>
  );
}
