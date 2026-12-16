import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { AnnullaEliminazione, testoDecisione, testoEliminazione } from "@/components/archivio";
import { FinestraModulo, Pulsante } from "@/components/azioni";
import { Avatar, Campo, Testata } from "@/components/ui";
import { db } from "@/db";
import { logAttivita, modificheFiscali, permessi, preventivi, richiesteCliente, richiesteEliminazione, richiesteModifica, richiesteProroga } from "@/db/schema";
import { GIORNI_RIPENSAMENTO, totali } from "@/lib/dominio";
import { euro, giorno, istante, periodo } from "@/lib/formato";
import { type CampoFiscale, DATI_FISCALI } from "@/lib/permessi-commerciali";
import { richiediPersona } from "@/lib/sessione";
import { decidiEliminazione } from "@/server/archivio";
import { decidiPermesso } from "@/server/aziendale";
import { decidiModificaFiscale, decidiPreventivo, decidiProroga, decidiRichiestaCliente } from "@/server/commerciale";
import { decidiModifica } from "@/server/operativo";

export const metadata: Metadata = { title: "Validazioni CEO" };

export default async function Approvazioni() {
  await richiediPersona("/approvazioni");
  const [pv, modifiche, ferie, disattivazioni, proroghe, fiscali, aperte] = await Promise.all([
    db().query.preventivi.findMany({ where: and(eq(preventivi.stato, "In approvazione CEO"), isNull(preventivi.archiviatoIl)), with: { cliente: true, righe: true }, orderBy: asc(preventivi.creatoIl) }),
    db().query.richiesteModifica.findMany({ where: eq(richiesteModifica.stato, "In attesa CEO"), with: { ordine: true, richiedente: true }, orderBy: asc(richiesteModifica.creatoIl) }),
    db().query.permessi.findMany({ where: eq(permessi.stato, "In attesa"), with: { persona: true }, orderBy: asc(permessi.dal) }),
    db().query.richiesteCliente.findMany({
      where: eq(richiesteCliente.stato, "In attesa CEO"),
      with: { cliente: true, richiedente: true },
      orderBy: asc(richiesteCliente.creatoIl),
    }),
    db().query.richiesteProroga.findMany({ where: eq(richiesteProroga.stato, "In attesa CEO"), with: { preventivo: true, richiedente: true }, orderBy: asc(richiesteProroga.creatoIl) }),
    db().query.modificheFiscali.findMany({ where: eq(modificheFiscali.stato, "In attesa CEO"), with: { cliente: true, richiedente: true }, orderBy: asc(modificheFiscali.creatoIl) }),
    db().query.richiesteEliminazione.findMany({ where: inArray(richiesteEliminazione.stato, ["In attesa CEO", "Programmata"]), with: { richiedente: true, decisoDa: true }, orderBy: asc(richiesteEliminazione.creatoIl) }),
  ]);
  // le attività del log non hanno una pagina propria: si leggono qui prima di decidere
  const idLog = aperte.flatMap((r) => (r.tipo === "Log" ? r.riferimenti.map(Number) : []));
  const attivita = idLog.length ? await db().select().from(logAttivita).where(inArray(logAttivita.id, idLog)).orderBy(asc(logAttivita.id)) : [];
  const eliminazioni = aperte.filter((r) => r.stato === "In attesa CEO");
  const programmate = aperte.filter((r) => r.stato === "Programmata");
  const attivitaDi = (r: (typeof aperte)[number]) =>
    r.tipo === "Log" && (
      <details className="small" style={{ marginTop: 4 }}>
        <summary style={{ cursor: "pointer" }}>Attività da eliminare</summary>
        <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>
          {attivita
            .filter((a) => r.riferimenti.includes(String(a.id)))
            .map((a) => (
              <li key={a.id}>
                {istante(a.creatoIl)} · {a.nome}: {a.azione}
              </li>
            ))}
        </ul>
      </details>
    );

  return (
    <>
      <Testata briciole="Validazioni CEO" titolo="Centro Approvazioni CEO" sotto="Tutte le richieste che richiedono autorizzazione alta in un’unica schermata" />
      <div className="grid">
        <div className="card">
          <h2>1. Preventivi fuori soglia / sconto extra ({pv.length})</h2>
          {pv.length === 0 && <div className="small mut">Nessun preventivo in attesa di approvazione.</div>}
          {pv.map((p) => {
            const t = totali(p.righe);
            return (
              <div key={p.id} className="alert a-amb" style={{ justifyContent: "space-between" }}>
                <div>
                  <b>
                    {p.codice} · {p.cliente.nome}
                  </b>{" "}
                  — {p.titolo}
                  <br />
                  <span className="small">
                    Totale imponibile: <b>{euro(t.netto)}</b> · Margine reale: <b>{t.margine.toFixed(1)}%</b> · Motivo: {p.motivoCeo || "Sconto extra"}
                  </span>
                </div>
                <div className="row">
                  <Link className="btn sm" href={`/preventivi/${p.codice}`}>
                    Dettaglio
                  </Link>
                  <Pulsante azione={decidiPreventivo} dati={{ id: p.id, esito: "Approvato" }} classe="btn sm ok">
                    Approva
                  </Pulsante>
                  <Pulsante azione={decidiPreventivo} dati={{ id: p.id, esito: "Rifiutato" }} classe="btn sm dang">
                    Rifiuta
                  </Pulsante>
                </div>
              </div>
            );
          })}
        </div>

        <div className="card">
          <h2>2. Richieste modifica preventivo dai Tecnici ({modifiche.length})</h2>
          {modifiche.length === 0 && <div className="small mut">Nessuna richiesta di modifica tecnica in attesa.</div>}
          {modifiche.map((m) => (
            <div key={m.id} className="alert a-vio" style={{ justifyContent: "space-between" }}>
              <div>
                <b>
                  {m.codice} · Ordine {m.ordine.codice}
                </b>{" "}
                (da {m.richiedente.nome})
                <br />
                {m.oggetto}
                <br />
                <span className="small">
                  Impatto economico: <b>{m.impatto}</b>
                </span>
              </div>
              <div className="row">
                <Link className="btn sm" href={`/ordini/${m.ordine.codice}`}>
                  Dettaglio
                </Link>
                <Pulsante azione={decidiModifica} dati={{ id: m.id, esito: "Approvata" }} classe="btn sm ok">
                  Autorizza modifica
                </Pulsante>
                <Pulsante azione={decidiModifica} dati={{ id: m.id, esito: "Rifiutata" }} classe="btn sm dang">
                  Respingi
                </Pulsante>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h2>3. Richieste permessi dipendenti ({ferie.length})</h2>
          {ferie.length === 0 && <div className="small mut">Nessuna richiesta permesso aperta.</div>}
          {ferie.map((p) => (
            <div key={p.id} className="chk" style={{ flexWrap: "wrap" }}>
              <Avatar persona={p.persona} /> <b>{p.persona.nome}</b> · {p.tipo} ({periodo(p.dal, p.al)}) — <span className="mut">{p.motivo}</span>
              <span className="sp" />
              <Pulsante azione={decidiPermesso} dati={{ id: p.id, esito: "Approvato" }} classe="btn sm ok">
                Approva
              </Pulsante>
              <Pulsante azione={decidiPermesso} dati={{ id: p.id, esito: "Rifiutato" }} classe="btn sm dang">
                Rifiuta
              </Pulsante>
            </div>
          ))}
        </div>

        <div className="card">
          <h2>4. Richieste di disattivazione e riattivazione clienti ({disattivazioni.length})</h2>
          {disattivazioni.length === 0 && <div className="small mut">Nessuna richiesta sui clienti in attesa.</div>}
          {disattivazioni.map((r) => (
            <div key={r.id} className={r.tipo === "Disattivazione" ? "alert a-red" : "alert a-grn"} style={{ justifyContent: "space-between" }}>
              <div>
                <b>
                  {r.tipo} · {r.cliente.codice} · {r.cliente.nome}
                </b>{" "}
                (da {r.richiedente.nome}, {istante(r.creatoIl)})
                <br />
                Motivo: {r.motivo}
              </div>
              <div className="row">
                <Link className="btn sm" href={`/clienti/${r.cliente.codice}`}>
                  Dettaglio
                </Link>
                <Pulsante azione={decidiRichiestaCliente} dati={{ id: r.id, esito: "Approvata" }} classe="btn sm ok">
                  Approva
                </Pulsante>
                <FinestraModulo titolo={`Rifiuta la ${r.tipo.toLowerCase()} di ${r.cliente.nome}`} bottone="Rifiuta" classe="btn sm dang" azione={decidiRichiestaCliente} dati={{ id: r.id, esito: "Rifiutata" }} invia="Rifiuta">
                  <Campo etichetta={`Commento per ${r.richiedente.nome} *`}>
                    <textarea className="in" name="commento" required rows={3} />
                  </Campo>
                </FinestraModulo>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h2>5. Proroghe della scadenza dei preventivi ({proroghe.length})</h2>
          {proroghe.length === 0 && <div className="small mut">Nessuna proroga in attesa.</div>}
          {proroghe.map((r) => (
            <div key={r.id} className="alert a-amb" style={{ justifyContent: "space-between" }}>
              <div>
                <b>
                  {r.preventivo.codice} · scadenza {r.scadenzaPrima ? giorno(r.scadenzaPrima) : "nessuna"} → {giorno(r.scadenzaNuova)}
                </b>{" "}
                (da {r.richiedente.nome}, {istante(r.creatoIl)})
                {r.motivo && (
                  <>
                    <br />
                    Motivo: {r.motivo}
                  </>
                )}
              </div>
              <div className="row">
                <Link className="btn sm" href={`/preventivi/${r.preventivo.codice}`}>
                  Dettaglio
                </Link>
                <Pulsante azione={decidiProroga} dati={{ id: r.id, esito: "Approvata" }} classe="btn sm ok">
                  Approva
                </Pulsante>
                <FinestraModulo titolo={`Rifiuta la proroga di ${r.preventivo.codice}`} bottone="Rifiuta" classe="btn sm dang" azione={decidiProroga} dati={{ id: r.id, esito: "Rifiutata" }} invia="Rifiuta">
                  <Campo etichetta={`Commento per ${r.richiedente.nome} *`}>
                    <textarea className="in" name="commento" required rows={3} />
                  </Campo>
                </FinestraModulo>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h2>6. Cambi di partita IVA o codice fiscale di clienti con ordini ({fiscali.length})</h2>
          {fiscali.length === 0 && <div className="small mut">Nessun cambio di dati fiscali in attesa.</div>}
          {fiscali.map((m) => (
            <div key={m.id} className="alert a-vio" style={{ justifyContent: "space-between" }}>
              <div>
                <b>
                  {m.cliente.codice} · {m.cliente.nome}
                </b>{" "}
                (da {m.richiedente.nome}, {istante(m.creatoIl)})
                <br />
                {DATI_FISCALI[m.campo as CampoFiscale]}: «{m.prima || "vuoto"}» → «{m.nuovo || "vuoto"}»
              </div>
              <div className="row">
                <Link className="btn sm" href={`/clienti/${m.cliente.codice}`}>
                  Dettaglio
                </Link>
                <Pulsante azione={decidiModificaFiscale} dati={{ id: m.id, esito: "Approvata" }} classe="btn sm ok">
                  Approva
                </Pulsante>
                <FinestraModulo titolo={`Rifiuta il cambio per ${m.cliente.nome}`} bottone="Rifiuta" classe="btn sm dang" azione={decidiModificaFiscale} dati={{ id: m.id, esito: "Rifiutata" }} invia="Rifiuta">
                  <Campo etichetta={`Commento per ${m.richiedente.nome} *`}>
                    <textarea className="in" name="commento" required rows={3} />
                  </Campo>
                </FinestraModulo>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h2>7. Richieste di eliminazione ({eliminazioni.length})</h2>
          {eliminazioni.length === 0 && <div className="small mut">Nessuna eliminazione in attesa.</div>}
          {eliminazioni.map((r) => (
            <div key={r.id} className="alert a-red" style={{ justifyContent: "space-between" }}>
              <div>
                <b>{r.nome}</b> (da {r.richiedente.nome}, {istante(r.creatoIl)})
                <br />
                Motivo: {r.motivo}
                {attivitaDi(r)}
              </div>
              <div className="row">
                {r.tipo !== "Log" && (
                  <Link className="btn sm" href={r.href}>
                    Dettaglio
                  </Link>
                )}
                <FinestraModulo titolo={`Approvi l'eliminazione? ${r.nome}`} bottone="Approva" classe="btn sm ok" azione={decidiEliminazione} dati={{ id: r.id, esito: "Approvata" }} invia={`Elimina tra ${GIORNI_RIPENSAMENTO} giorni`}>
                  <p className="nota">Va subito in archivio e tra {GIORNI_RIPENSAMENTO} giorni si elimina da sola, per sempre. Fino ad allora puoi annullare da qui, tra le eliminazioni programmate.</p>
                </FinestraModulo>
                <FinestraModulo titolo={`Rifiuta l'eliminazione: ${r.nome}`} bottone="Rifiuta" classe="btn sm dang" azione={decidiEliminazione} dati={{ id: r.id, esito: "Rifiutata" }} invia="Rifiuta">
                  <Campo etichetta={`Commento per ${r.richiedente.nome} *`}>
                    <textarea className="in" name="commento" required maxLength={500} rows={3} />
                  </Campo>
                </FinestraModulo>
              </div>
            </div>
          ))}
        </div>

        <div className="card">
          <h2>8. Eliminazioni programmate ({programmate.length})</h2>
          {programmate.length === 0 && <div className="small mut">Nessuna eliminazione programmata.</div>}
          {programmate.map((r) => (
            <div key={r.id} className="alert a-amb" style={{ justifyContent: "space-between" }}>
              <div>
                <b>{r.nome}</b> · {testoEliminazione(r).toLowerCase()}
                <br />
                Eliminazione {testoDecisione(r)}. Motivo: {r.motivo}
                {attivitaDi(r)}
              </div>
              <AnnullaEliminazione id={r.id} nome={r.nome} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
