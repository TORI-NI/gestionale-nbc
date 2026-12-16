import { and, asc, desc, eq, inArray, lt, ne } from "drizzle-orm";
import type { Metadata } from "next";
import type { ComponentProps } from "react";
import { notFound } from "next/navigation";
import { Archivia, AvvisoArchivio, AvvisoEliminazione, Elimina, Ripristina } from "@/components/archivio";
import { CampoAuto, FinestraModulo, Modulo, Pulsante } from "@/components/azioni";
import { TrovaPezzo } from "@/components/fotocamera";
import { Icona } from "@/components/icona";
import { Link } from "@/components/link";
import { CopiaLinkCliente } from "@/components/link-cliente";
import { Campo, Cronologia, Scelta, Stato, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { articoli, movimenti, ordineRighe, ordini, staff, storico } from "@/db/schema";
import { AVVISI_MANCANTE, CENTRALE, CORRIERI, MOTIVI_MANCANTE, STATI_ORDINE, disponibilita, nomeMagazzino } from "@/lib/dominio";
import { giorno, istante } from "@/lib/formato";
import { percorsoCliente } from "@/lib/link-cliente";
import { decideEliminazioni } from "@/lib/permessi-archivio";
import { richiediPersona } from "@/lib/sessione";
import { eliminazioniAperte } from "@/server/eliminazioni";
import { creaLinkCliente, rigeneraLinkCliente, salvaNotaCliente } from "@/server/link-cliente";
import { giacenzeMagazzini, magazziniOrdini } from "@/server/magazzino";
import { impostaArrivoPrevisto, inviaTaskPezzi, pezzoArrivato, segnalaMancante } from "@/server/mancanti";
import { aggiornaStatoOrdine, assegnaOrdine, generaDdt, registraSpedizione, richiediModifica, salvaNoteTecniche, salvaSeriali, segnaPronto } from "@/server/operativo";

export const metadata: Metadata = { title: "Ordine" };

type Impegno = { codice: string; qty: number; prelevato: boolean; chi?: string; quando: Date };

/**
 * Disponibilità a magazzino e altri ordini aperti che usano gli stessi articoli (#29),
 * nel magazzino dell'ordine: il Centrale o il negozio dove sono stati trasferiti i pezzi (#76).
 */
async function impegni(o: { id: number; creatoIl: Date }, codici: string[]) {
  const dove = (await magazziniOrdini(db(), [o.id])).get(o.id) ?? CENTRALE;
  if (!codici.length) return { dove, giacenze: new Map<string, { qty: number; servizio: boolean }>(), prelievi: new Map<string, { chi: string; quando: Date }>(), altri: new Map<string, Impegno[]>() };
  const prelievo = (ordineIds: number[]) =>
    db()
      .select({ ordineId: movimenti.ordineId, codice: movimenti.articoloCodice, chi: staff.nome, quando: movimenti.creatoIl })
      .from(movimenti)
      .innerJoin(staff, eq(staff.id, movimenti.staffId))
      .where(and(inArray(movimenti.ordineId, ordineIds), inArray(movimenti.articoloCodice, codici), lt(movimenti.delta, 0)))
      .orderBy(desc(movimenti.creatoIl));
  const [arts, perMagazzino, propri, tutte] = await Promise.all([
    db().select({ codice: articoli.codice, tipo: articoli.tipo }).from(articoli).where(inArray(articoli.codice, codici)),
    giacenzeMagazzini(db(), codici),
    prelievo([o.id]),
    db()
      .select({ ordineId: ordini.id, codice: ordini.codice, articolo: ordineRighe.articoloCodice, qty: ordineRighe.qty, creatoIl: ordini.creatoIl, prelevatoIl: ordini.prelevatoIl })
      .from(ordineRighe)
      .innerJoin(ordini, eq(ordini.id, ordineRighe.ordineId))
      .where(and(inArray(ordineRighe.articoloCodice, codici), ne(ordini.id, o.id), ne(ordini.stato, "Pronto / Spedito")))
      .orderBy(asc(ordini.creatoIl), asc(ordini.id)),
  ]);
  const magazziniAltri = await magazziniOrdini(db(), [...new Set(tutte.map((r) => r.ordineId))]);
  const altre = tutte.filter((r) => (magazziniAltri.get(r.ordineId) ?? CENTRALE) === dove);
  const presi = altre.length ? await prelievo([...new Set(altre.map((r) => r.ordineId))]) : [];
  const giacenze = new Map(arts.map((a) => [a.codice, { qty: perMagazzino.get(a.codice)?.get(dove) ?? 0, servizio: a.tipo === "Servizio" }]));
  const prelievi = new Map<string, { chi: string; quando: Date }>();
  for (const m of propri) if (!prelievi.has(m.codice)) prelievi.set(m.codice, { chi: m.chi, quando: m.quando });
  const altri = new Map<string, Impegno[]>();
  for (const r of altre) {
    if (!r.articolo) continue;
    const m = presi.find((p) => p.ordineId === r.ordineId && p.codice === r.articolo);
    const voce: Impegno = { codice: r.codice, qty: r.qty, prelevato: !!r.prelevatoIl, chi: m?.chi, quando: m?.quando ?? r.prelevatoIl ?? r.creatoIl };
    altri.set(r.articolo, [...(altri.get(r.articolo) ?? []), voce]);
  }
  // prima chi ha già prelevato (dal più recente), poi gli ordini in coda
  for (const v of altri.values()) v.sort((a, b) => Number(b.prelevato) - Number(a.prelevato) || (a.prelevato ? b.quando.getTime() - a.quando.getTime() : 0));
  return { dove, giacenze, prelievi, altri };
}

type Dettaglio = NonNullable<Awaited<ReturnType<typeof leggiOrdine>>>;

const leggiOrdine = async (codice: string) =>
  db().query.ordini.findFirst({
    where: eq(ordini.codice, codice),
    with: { cliente: true, tecnico: true, preventivo: true, ddt: true, archiviatoDa: { columns: { nome: true } }, righe: { orderBy: asc(ordineRighe.id), with: { segnalatoDa: true } }, storico: { orderBy: [desc(storico.creatoIl), desc(storico.id)] } },
  });

type Archivio = { decide: boolean; daEliminare?: ComponentProps<typeof AvvisoEliminazione>["eliminazione"] };

/** #84: il magazzino archivia gli ordini spediti e chiede di eliminare quelli nati per errore, prima che muovano merce. */
function ComandiArchivio({ o, decide, daEliminare }: { o: Dettaglio } & Archivio) {
  const comune = { tipo: "Ordine", id: o.id, nome: o.codice } as const;
  return (
    <>
      {o.stato === "Pronto / Spedito" && !o.archiviatoIl && <Archivia {...comune} />}
      {!daEliminare && !o.prelevatoIl && !o.ddt && <Elimina {...comune} decide={decide} />}
    </>
  );
}

function AvvisiArchivio({ o, decide, daEliminare }: { o: Dettaglio } & Archivio) {
  return (
    <>
      {o.archiviatoIl && daEliminare?.stato !== "Programmata" && (
        <AvvisoArchivio testo="Ordine archiviato" motivo={o.motivoArchivio} il={o.archiviatoIl} da={o.archiviatoDa?.nome}>
          <Ripristina tipo="Ordine" id={o.id} nome={o.codice} classe="btn sm" />
        </AvvisoArchivio>
      )}
      <AvvisoEliminazione eliminazione={daEliminare} nome={o.codice} decide={decide} />
    </>
  );
}

/** DDT e spedizione: restano anche quando l'ordine è pronto, finché il magazzino non lo affida al corriere. */
function Spedizione({ o, magazzino }: { o: Dettaglio; magazzino: boolean }) {
  const spedito = o.stato === "Pronto / Spedito";
  return (
    <>
      {magazzino && !o.ddt && o.prelevatoIl && (
        <FinestraModulo titolo={`Genera DDT · ${o.codice}`} bottone="Genera DDT" icona="print" azione={generaDdt} dati={{ id: o.id }} invia="Genera DDT">
          <div className="grid g2">
            <Campo etichetta="Colli">
              <input className="in" type="number" name="colli" min="1" defaultValue="1" required />
            </Campo>
            <Campo etichetta="Peso totale (kg)">
              <input className="in" type="number" name="peso" min="0" step="0.1" defaultValue="12" required />
            </Campo>
          </div>
        </FinestraModulo>
      )}
      {o.ddt && (
        <a className="btn" href={`/stampa/ddt/${o.ddt.numero}`} target="_blank">
          <Icona nome="dl" /> Apri {o.ddt.numero}
        </a>
      )}
      {magazzino && !(spedito && o.corriere) && (
        <FinestraModulo titolo={`Corriere & Tracking · ${o.codice}`} bottone="Corriere / Tracking" icona="truck" azione={registraSpedizione} dati={{ id: o.id }} invia="Conferma spedizione">
          {!spedito && <p className="small mut nota">La conferma porta l&apos;ordine in «Pronto / Spedito».</p>}
          <div className="grid g2">
            <Campo etichetta="Corriere esterno">
              <Scelta name="corriere" voci={CORRIERI} defaultValue={o.corriere ?? "BRT"} />
            </Campo>
            <Campo etichetta="Codice tracking" aiuto="Non serve per il ritiro in sede">
              <input className="in" name="tracking" defaultValue={o.tracking} />
            </Campo>
          </div>
        </FinestraModulo>
      )}
    </>
  );
}

/** #98: un ordine «Pronto / Spedito» è un riepilogo in sola lettura, senza comandi di lavorazione. */
/** #106: link pubblico per il cliente e nota che vede nella pagina del suo ordine. */
function LinkCliente({ o }: { o: Dettaglio }) {
  return (
    <>
      {o.codicePubblico ? (
        <>
          <CopiaLinkCliente percorso={percorsoCliente(o.codice, o.codicePubblico)} />
          <Pulsante azione={rigeneraLinkCliente} dati={{ id: o.id }} classe="btn sm">
            Rigenera link
          </Pulsante>
        </>
      ) : (
        <Pulsante azione={creaLinkCliente} dati={{ id: o.id }} classe="btn">
          Crea link per il cliente
        </Pulsante>
      )}
      <FinestraModulo titolo={`Nota per il cliente · ${o.codice}`} bottone={o.notaCliente ? "Modifica nota per il cliente" : "Nota per il cliente"} azione={salvaNotaCliente} dati={{ id: o.id }} invia="Salva nota">
        <p className="small mut nota">Il cliente la vede nella pagina del suo ordine. Lascia vuoto per toglierla.</p>
        <Campo etichetta="Messaggio per il cliente">
          <textarea className="in" name="nota" rows={3} maxLength={500} defaultValue={o.notaCliente} placeholder="La scheda video arriva venerdì: consegna prevista lunedì." />
        </Campo>
      </FinestraModulo>
    </>
  );
}

// un ordine spedito resta da seguire per il cliente: link e nota restano anche nel riepilogo
function Riepilogo({ o, magazzino, archivio, conCliente }: { o: Dettaglio; magazzino: boolean; archivio: Archivio; conCliente: boolean }) {
  return (
    <>
      <Testata sezione="/ordini" briciole={[[o.codice]]} titolo={`${o.codice} · ${o.cliente.nome}`} indietro="/ordini" accanto={<Stato valore={o.stato} />}>
        {conCliente && <LinkCliente o={o} />}
        <Spedizione o={o} magazzino={magazzino} />
        {magazzino && <ComandiArchivio o={o} {...archivio} />}
      </Testata>
      {magazzino && <AvvisiArchivio o={o} {...archivio} />}
      <div className="grid side2">
        <div className="card p0 scorri" style={{ alignSelf: "start" }}>
          <div style={{ padding: "14px 14px 6px" }}>
            <h2 style={{ margin: 0 }}>{o.titolo}</h2>
            <div className="small mut">{o.cliente.nome}</div>
          </div>
          <table>
            <thead>
              <tr>
                <th>Componente</th>
                <th className="n">Q.tà</th>
                <th>Seriali / Lotto</th>
              </tr>
            </thead>
            <tbody>
              {o.righe.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.descrizione}</b>
                    <div className="small mut">{r.articoloCodice ?? "Voce personalizzata"}</div>
                  </td>
                  <td className="n">{r.qty}</td>
                  <td>{r.seriali || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card">
            <h2>Spedizione</h2>
            <p className="small" style={{ margin: 0 }}>
              {o.ddt ? <>DDT <b>{o.ddt.numero}</b></> : "DDT non ancora generato"}
              <br />
              {o.corriere ? <>Corriere <b>{o.corriere}</b>{o.tracking && <> · Tracking <b>{o.tracking}</b></>}</> : "Non ancora affidato al corriere"}
            </p>
          </div>
          {o.noteTecniche && (
            <div className="card">
              <h2>Note di lavorazione</h2>
              <p className="small" style={{ margin: 0, whiteSpace: "pre-line" }}>{o.noteTecniche}</p>
            </div>
          )}
          <div className="card">
            <h2>Cronologia ordine</h2>
            <Cronologia voci={o.storico} />
          </div>
        </div>
      </div>
    </>
  );
}

export default async function Ordine({ params }: { params: Promise<{ codice: string }> }) {
  const io = await richiediPersona("/ordini");
  const o = await leggiOrdine((await params).codice);
  // un tecnico vede i propri ordini e quelli ancora da assegnare, come nell'elenco
  if (!o || (io.ruolo === "tec" && o.tecnicoId !== null && o.tecnicoId !== io.id)) notFound();

  const magazzino = io.ruolo === "ceo" || io.ruolo === "mag";
  const officina = io.ruolo === "ceo" || (io.ruolo === "tec" && o.tecnicoId === io.id);
  const lavora = magazzino || officina;
  const tecnici = magazzino ? await db().select().from(staff).where(and(eq(staff.ruolo, "tec"), eq(staff.attivo, true))).orderBy(asc(staff.nome)) : [];
  const attuale = STATI_ORDINE.indexOf(o.stato);
  // #106: chi parla con il cliente gestisce il suo link pubblico e la nota che vede
  const conCliente = io.ruolo === "ceo" || io.ruolo === "comm" || io.ruolo === "mag";
  const archivio: Archivio = { decide: decideEliminazioni(io.ruolo), daEliminare: magazzino ? (await eliminazioniAperte("Ordine")).get(String(o.id)) : undefined };
  if (o.stato === "Pronto / Spedito") return <Riepilogo o={o} magazzino={magazzino} archivio={archivio} conCliente={conCliente} />;
  const codiciArticoli = [...new Set(o.righe.flatMap((r) => r.articoloCodice ?? []))];
  const { dove, giacenze, prelievi, altri } = await impegni(o, codiciArticoli);
  // #101: codici a barre dei pezzi, per trovarli con la fotocamera (qui l'ordine non è ancora concluso)
  const eanPezzi = lavora && codiciArticoli.length ? await db().select({ codice: articoli.codice, ean: articoli.ean }).from(articoli).where(inArray(articoli.codice, codiciArticoli)) : [];
  const vociScansione = o.righe.flatMap((r) => (r.articoloCodice ? [{ riga: r.id, codice: r.articoloCodice, ean: eanPezzi.find((e) => e.codice === r.articoloCodice)?.ean ?? null }] : []));
  const inAttesa = o.righe.filter((r) => r.mancanteIl);
  const prima = (i: Impegno) => !i.prelevato && i.quando.getTime() <= o.creatoIl.getTime();

  return (
    <>
      <Testata sezione="/ordini" briciole={[[o.codice]]} titolo={`${o.codice} · ${o.cliente.nome}`} indietro="/ordini" accanto={<Stato valore={o.stato} />}>
        {lavora && vociScansione.length > 0 && <TrovaPezzo voci={vociScansione} />}
        {conCliente && <LinkCliente o={o} />}
        <Spedizione o={o} magazzino={magazzino} />
        {magazzino && <ComandiArchivio o={o} {...archivio} />}
        {officina && (
          <FinestraModulo titolo={`Richiedi modifica preventivo · ${o.codice}`} bottone="Richiedi modifica preventivo" icona="wrench" classe="btn warn" azione={richiediModifica} dati={{ id: o.id }} invia="Invia a CEO e Commerciale">
            <p className="small mut nota">Da usare se in assemblaggio serve cambiare un componente, aggiornare un prezzo o segnalare una variante tecnica.</p>
            <div className="grid">
              <Campo etichetta="Descrizione modifica richiesta *">
                <textarea className="in" name="oggetto" required placeholder="Es. La scheda video scelta non entra nel case standard: serve upgrade a Case XL (+35 €)." />
              </Campo>
              <Campo etichetta="Impatto economico stimato">
                <input className="in" name="impatto" placeholder="Es. +35,00 € oppure Nessun sovrapprezzo" />
              </Campo>
            </div>
          </FinestraModulo>
        )}
      </Testata>
      {magazzino && <AvvisiArchivio o={o} {...archivio} />}

      {inAttesa.length > 0 && (
        <div className="alert a-amb">
          <span>
            <b>{inAttesa.length === 1 ? "1 componente in attesa:" : `${inAttesa.length} componenti in attesa:`}</b>{" "}
            {inAttesa
              .map((r) => `${r.descrizione}${r.segnalatoDa ? `, segnalato da ${r.segnalatoDa.nome}` : ""} il ${istante(r.mancanteIl!)} · arrivo previsto ${r.arrivoPrevisto ? giorno(r.arrivoPrevisto) : "da definire"}`)
              .join(" — ")}
          </span>
        </div>
      )}

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row">
          <div>
            <b>{o.titolo}</b>
            <div className="small mut">
              Preventivo collegato: {o.preventivo ? <Link href={`/preventivi/${o.preventivo.codice}`}>{o.preventivo.codice}</Link> : "Ordine diretto"} · Tecnico assegnato: <b>{o.tecnico?.nome ?? "Non ancora assegnato"}</b>
            </div>
          </div>
          <span className="sp" />
          {magazzino && (
            <Modulo azione={assegnaOrdine} dati={{ id: o.id }} className="row">
              <Scelta name="tecnicoId" aria-label="Tecnico" style={{ width: 200 }} defaultValue={o.tecnicoId ?? ""} voci={[{ valore: "", testo: "-- Assegna a Tecnico --" }, ...tecnici.map((t) => ({ valore: t.id, testo: t.nome }))]} />
              <button type="submit" className="btn pri">
                Assegna
              </button>
            </Modulo>
          )}
          {officina && o.tecnicoId && (
            <Modulo azione={aggiornaStatoOrdine} dati={{ id: o.id }} className="row">
              <Scelta key={o.stato} name="stato" aria-label="Stato ordine" style={{ width: 210 }} defaultValue={o.stato} voci={STATI_ORDINE.slice(1)} />
              <button type="submit" className="btn ok">
                Aggiorna stato
              </button>
            </Modulo>
          )}
        </div>
        <div className="stp">
          {STATI_ORDINE.map((s, i) => (
            <div key={s} data-n={i + 1} className={i < attuale ? "done" : i === attuale ? "cur" : ""} aria-current={i === attuale ? "step" : undefined}>
              {s}
            </div>
          ))}
        </div>
        {magazzino && !o.prelevatoIl && <div className="small mut">Assegnando l&apos;ordine, i pezzi vengono scaricati dall&apos;inventario.</div>}
        {o.corriere && (
          <div className="alert a-blu" style={{ margin: 0 }}>
            <span>
              Spedizione: <b>{o.corriere}</b>
              {o.tracking && (
                <>
                  {" "}
                  · Tracking: <b>{o.tracking}</b>
                </>
              )}
            </span>
          </div>
        )}
      </div>

      <div className="grid side2">
        <div className="card p0 scorri" style={{ alignSelf: "start" }}>
          <div className="row" style={{ padding: "14px 14px 6px" }}>
            <h2 style={{ margin: 0 }}>Distinta componenti &amp; checklist tecnica</h2>
            <span className="sp" />
            {officina && inAttesa.length > 0 && (
              <Pulsante azione={inviaTaskPezzi} dati={{ id: o.id }} classe="btn sm warn" icona="truck">
                Invia task pezzi mancanti a Magazzino e Amministrazione
              </Pulsante>
            )}
          </div>
          <table>
            <thead>
              <tr>
                <th>Articolo</th>
                <th className="n">Q.tà</th>
                <th>Disponibilità</th>
                <th>Impegnato per</th>
                <th>Seriali / Lotto</th>
                <th>Stato</th>
              </tr>
            </thead>
            <tbody>
              {o.righe.map((r) => {
                // una voce personalizzata non ha articolo: niente giacenza, prelievi o altri ordini da mostrare
                const codice = r.articoloCodice ?? "";
                const a = giacenze.get(codice);
                const preso = prelievi.get(codice);
                const usi = a?.servizio ? [] : (altri.get(codice) ?? []);
                const d = disponibilita({
                  fuoriCatalogo: !codice,
                  servizio: a?.servizio ?? r.servizio,
                  segnalato: !!r.mancanteIl,
                  prelevato: !!o.prelevatoIl,
                  qty: r.qty,
                  giacenza: a?.qty ?? 0,
                  inCodaPrima: usi.filter(prima).reduce((n, i) => n + i.qty, 0),
                });
                return (
                  <tr key={r.id} id={`riga-${r.id}`} style={r.mancanteIl ? { background: "var(--amb)" } : undefined}>
                    <td>
                      <b>{r.descrizione}</b>
                      <div className="small mut">{r.articoloCodice ?? "Voce personalizzata"}</div>
                    </td>
                    <td className="n">{r.qty}</td>
                    <td>
                      <Tag colore={d.colore}>{d.stato}</Tag>
                      {r.mancanteIl && <div className="small mut">{r.mancanteMotivo.toLowerCase()} · {r.mancanteQty ?? r.qty} pz</div>}
                      {!r.mancanteIl && d.stato === "Prelevato" && preso && (
                        <div className="small mut">
                          {istante(preso.quando)} · {preso.chi}
                        </div>
                      )}
                      {d.stato === "Fuori catalogo" && <div className="small mut">da procurare a parte</div>}
                      {codice && d.stato !== "Servizio" && <div className="small mut">{dove === CENTRALE ? "a magazzino" : `in ${nomeMagazzino(dove)}`} {o.prelevatoIl && !r.mancanteIl ? "ancora " : ""}<b>{a?.qty ?? 0} pz</b></div>}
                    </td>
                    <td className="small">
                      {usi.length === 0
                        ? <span className="mut">—</span>
                        : usi.slice(0, 3).map((i) => (
                            <div key={i.codice} style={{ marginBottom: 4 }}>
                              <Link href={`/ordini/${i.codice}`}>{i.codice}</Link> · {i.prelevato ? <>Prelevato{i.chi && <> da <b>{i.chi}</b></>}</> : "In coda (da preparare)"}
                              <div className="mut">
                                {i.prelevato ? istante(i.quando) : `ordine del ${istante(i.quando)}`} · {i.qty} pz
                              </div>
                            </div>
                          ))}
                      {usi.length > 3 && <div className="mut">e altri {usi.length - 3} ordini</div>}
                    </td>
                    <td>{lavora ? <CampoAuto azione={salvaSeriali} dati={{ id: o.id, rigaId: r.id, aggiornatoIl: r.aggiornatoIl.toISOString() }} nome="seriali" valore={r.seriali} etichetta={`Seriali di ${r.descrizione}`} className="in basso" placeholder="Scansiona S/N..." /> : r.seriali || "—"}</td>
                    <td>
                      {r.mancanteIl ? (
                        <>
                          <Stato valore="In attesa pezzo" />
                          {magazzino ? (
                            <div style={{ margin: "6px 0" }}>
                              <CampoAuto azione={impostaArrivoPrevisto} dati={{ id: o.id, rigaId: r.id }} nome="arrivo" valore={r.arrivoPrevisto ?? ""} etichetta={`Arrivo previsto di ${r.descrizione}`} className="in" type="date" title="Arrivo previsto" style={{ height: 30, width: 150 }} />
                            </div>
                          ) : (
                            <div className="small mut" style={{ margin: "4px 0" }}>
                              arrivo previsto <b>{r.arrivoPrevisto ? giorno(r.arrivoPrevisto) : "da definire"}</b>
                            </div>
                          )}
                          {lavora && (
                            <Pulsante azione={pezzoArrivato} dati={{ id: o.id, rigaId: r.id }} classe="btn sm">
                              Pezzo arrivato
                            </Pulsante>
                          )}
                        </>
                      ) : lavora ? (
                        <div className="row" style={{ gap: 6 }}>
                          <Pulsante azione={segnaPronto} dati={{ id: o.id, rigaId: r.id, pronto: !r.pronto }} classe={`btn sm ${r.pronto ? "ok" : ""}`}>
                            {r.pronto ? "✓ Pronto" : "Segna pronto"}
                          </Pulsante>
                          {officina && !r.pronto && d.stato !== "Servizio" && (
                            <FinestraModulo titolo={`Segnala pezzo mancante · ${o.codice}`} bottone="Segnala mancante" classe="btn sm warn" nomeAccessibile={`Segnala mancante: ${r.descrizione}`} azione={segnalaMancante} dati={{ id: o.id, rigaId: r.id }} invia="Invia segnalazione">
                              <p className="small mut nota">Avvisa subito chi può procurare il pezzo. La riga passa in «In attesa pezzo» finché non arriva.</p>
                              <div className="grid">
                                <Campo etichetta="Componente">
                                  <input className="in" readOnly value={codice ? `${r.descrizione} · ${codice}` : r.descrizione} />
                                </Campo>
                                <div className="grid g2">
                                  <Campo etichetta="Motivo *">
                                    <Scelta name="motivo" voci={MOTIVI_MANCANTE} required />
                                  </Campo>
                                  <Campo etichetta="Quantità mancante *">
                                    <input className="in" type="number" name="qty" min="1" max={r.qty} defaultValue={r.qty} required />
                                  </Campo>
                                </div>
                                <Campo etichetta="Chi avvisare *">
                                  <Scelta name="avvisa" voci={Object.entries(AVVISI_MANCANTE).map(([valore, v]) => ({ valore, testo: v.testo }))} required />
                                </Campo>
                                <Campo etichetta="Nota">
                                  <textarea className="in" name="nota" placeholder="Es. confezione aperta, manca un modulo" />
                                </Campo>
                              </div>
                            </FinestraModulo>
                          )}
                        </div>
                      ) : r.pronto ? (
                        "✓ Pronto"
                      ) : (
                        "Da completare"
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <div className="small mut" style={{ padding: "10px 14px" }}>
            «Impegnato per» mostra gli altri ordini aperti che usano lo stesso articolo: chi ha prelevato il pezzo e quando, oppure gli ordini ancora in coda.
          </div>
        </div>
        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card">
            <h2>Note di lavorazione</h2>
            {lavora ? (
              <Modulo key={o.aggiornatoIl.toISOString()} azione={salvaNoteTecniche} dati={{ id: o.id, aggiornatoIl: o.aggiornatoIl.toISOString() }}>
                <textarea className="in" name="note" aria-label="Note di lavorazione" defaultValue={o.noteTecniche} placeholder="Appunti tecnici, stress test, configurazione BIOS..." />
                <button type="submit" className="btn sm pri" style={{ marginTop: 8 }}>
                  Salva note
                </button>
              </Modulo>
            ) : (
              <p className="small">{o.noteTecniche || "Nessuna nota."}</p>
            )}
          </div>
          <div className="card">
            <h2>Cronologia ordine</h2>
            <Cronologia voci={o.storico} />
          </div>
        </div>
      </div>
    </>
  );
}
