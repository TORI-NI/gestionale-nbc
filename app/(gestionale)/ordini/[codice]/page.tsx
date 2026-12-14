import { and, asc, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CampoAuto, FinestraModulo, Modulo, Pulsante } from "@/components/azioni";
import { Icona } from "@/components/icona";
import { Campo, Cronologia, Scelta, Stato, Testata } from "@/components/ui";
import { db } from "@/db";
import { ordineRighe, ordini, staff, storico } from "@/db/schema";
import { CORRIERI, STATI_ORDINE } from "@/lib/dominio";
import { richiediPersona } from "@/lib/sessione";
import { aggiornaStatoOrdine, assegnaOrdine, generaDdt, registraSpedizione, richiediModifica, salvaNoteTecniche, salvaSeriali, segnaPronto } from "@/server/operativo";

export const metadata: Metadata = { title: "Ordine" };

export default async function Ordine({ params }: { params: Promise<{ codice: string }> }) {
  const io = await richiediPersona("/ordini");
  const o = await db().query.ordini.findFirst({
    where: eq(ordini.codice, (await params).codice),
    with: { cliente: true, tecnico: true, preventivo: true, ddt: true, righe: { orderBy: asc(ordineRighe.id) }, storico: { orderBy: [desc(storico.creatoIl), desc(storico.id)] } },
  });
  // un tecnico vede i propri ordini e quelli ancora da assegnare, come nell'elenco
  if (!o || (io.ruolo === "tec" && o.tecnicoId !== null && o.tecnicoId !== io.id)) notFound();

  const magazzino = io.ruolo === "ceo" || io.ruolo === "mag";
  const officina = io.ruolo === "ceo" || (io.ruolo === "tec" && o.tecnicoId === io.id);
  const lavora = magazzino || officina;
  const tecnici = magazzino ? await db().select().from(staff).where(and(eq(staff.ruolo, "tec"), eq(staff.attivo, true))).orderBy(asc(staff.nome)) : [];
  const attuale = STATI_ORDINE.indexOf(o.stato);
  const concluso = o.stato === "Pronto / Spedito";

  return (
    <>
      <Testata briciole={`Ordini & Assemblaggio › ${o.codice}`} titolo={`${o.codice} · ${o.cliente.nome}`} indietro="/ordini" accanto={<Stato valore={o.stato} />}>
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
        {magazzino && (
          <FinestraModulo titolo={`Corriere & Tracking · ${o.codice}`} bottone="Corriere / Tracking" icona="truck" azione={registraSpedizione} dati={{ id: o.id }} invia="Conferma spedizione">
            <p className="small mut nota">La conferma porta l&apos;ordine in «Pronto / Spedito».</p>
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

      <div className="card" style={{ marginBottom: 14 }}>
        <div className="row">
          <div>
            <b>{o.titolo}</b>
            <div className="small mut">
              Preventivo collegato: {o.preventivo ? <Link href={`/preventivi/${o.preventivo.codice}`}>{o.preventivo.codice}</Link> : "Ordine diretto"} · Tecnico assegnato: <b>{o.tecnico?.nome ?? "Non ancora assegnato"}</b>
            </div>
          </div>
          <span className="sp" />
          {magazzino && !concluso && (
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
            <div key={s} data-n={i + 1} className={concluso || i < attuale ? "done" : i === attuale ? "cur" : ""} aria-current={i === attuale ? "step" : undefined}>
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
          <div style={{ padding: "14px 14px 6px" }}>
            <h2>Distinta componenti &amp; checklist tecnica</h2>
          </div>
          <table>
            <thead>
              <tr>
                <th>Articolo</th>
                <th className="n">Q.tà</th>
                <th>Seriali / Lotto</th>
                <th>Stato</th>
              </tr>
            </thead>
            <tbody>
              {o.righe.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.descrizione}</b>
                    <div className="small mut">{r.articoloCodice}</div>
                  </td>
                  <td className="n">{r.qty}</td>
                  <td>{lavora ? <CampoAuto azione={salvaSeriali} dati={{ id: o.id, rigaId: r.id }} nome="seriali" valore={r.seriali} etichetta={`Seriali di ${r.descrizione}`} className="in basso" placeholder="Scansiona S/N..." /> : r.seriali || "—"}</td>
                  <td>
                    {lavora ? (
                      <Pulsante azione={segnaPronto} dati={{ id: o.id, rigaId: r.id, pronto: !r.pronto }} classe={`btn sm ${r.pronto ? "ok" : ""}`}>
                        {r.pronto ? "✓ Pronto" : "Segna pronto"}
                      </Pulsante>
                    ) : r.pronto ? (
                      "✓ Pronto"
                    ) : (
                      "Da completare"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card">
            <h2>Note di lavorazione</h2>
            {lavora ? (
              <Modulo azione={salvaNoteTecniche} dati={{ id: o.id }}>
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
