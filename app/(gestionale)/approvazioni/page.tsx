import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { FinestraModulo, Pulsante } from "@/components/azioni";
import { Avatar, Campo, Testata } from "@/components/ui";
import { db } from "@/db";
import { permessi, preventivi, richiesteCliente, richiesteModifica } from "@/db/schema";
import { totali } from "@/lib/dominio";
import { euro, istante, periodo } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { decidiPermesso } from "@/server/aziendale";
import { decidiRichiestaCliente, decidiPreventivo } from "@/server/commerciale";
import { decidiModifica } from "@/server/operativo";

export const metadata: Metadata = { title: "Validazioni CEO" };

export default async function Approvazioni() {
  await richiediPersona("/approvazioni");
  const [pv, modifiche, ferie, disattivazioni] = await Promise.all([
    db().query.preventivi.findMany({ where: eq(preventivi.stato, "In approvazione CEO"), with: { cliente: true, righe: true }, orderBy: asc(preventivi.creatoIl) }),
    db().query.richiesteModifica.findMany({ where: eq(richiesteModifica.stato, "In attesa CEO"), with: { ordine: true, richiedente: true }, orderBy: asc(richiesteModifica.creatoIl) }),
    db().query.permessi.findMany({ where: eq(permessi.stato, "In attesa"), with: { persona: true }, orderBy: asc(permessi.dal) }),
    db().query.richiesteCliente.findMany({
      where: eq(richiesteCliente.stato, "In attesa CEO"),
      with: { cliente: true, richiedente: true },
      orderBy: asc(richiesteCliente.creatoIl),
    }),
  ]);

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
      </div>
    </>
  );
}
