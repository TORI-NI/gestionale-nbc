import { and, desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FinestraModulo, Modulo } from "@/components/azioni";
import { BarraCompletezza, StatoCliente } from "@/components/cliente";
import { NuovoPreventivo } from "@/components/nuovo-preventivo";
import { Campo, Cronologia, Scelta, Stato, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti, ordini, preventivi, richiesteCliente, staff, storico } from "@/db/schema";
import { CANALE_NON_INDICATO, CANALI_CLIENTE, puoVedere } from "@/lib/dominio";
import { istante } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { aggiungiNota, chiediDisattivazione, chiediRiattivazione, disattivaCliente, riattivaCliente, salvaCliente } from "@/server/commerciale";

export const metadata: Metadata = { title: "Cliente" };

export default async function Cliente({ params }: { params: Promise<{ codice: string }> }) {
  const io = await richiediPersona("/clienti");
  const [c] = await db().select().from(clienti).where(eq(clienti.codice, (await params).codice));
  if (!c) notFound();
  const [pv, od, note, [inAttesa], [disattivatoDa]] = await Promise.all([
    db().select().from(preventivi).where(eq(preventivi.clienteId, c.id)).orderBy(desc(preventivi.id)),
    db().select().from(ordini).where(eq(ordini.clienteId, c.id)).orderBy(desc(ordini.id)),
    db().select().from(storico).where(eq(storico.clienteId, c.id)).orderBy(desc(storico.creatoIl), desc(storico.id)),
    db()
      .select()
      .from(richiesteCliente)
      .where(and(eq(richiesteCliente.clienteId, c.id), eq(richiesteCliente.stato, "In attesa CEO"))),
    c.disattivatoDaId ? db().select({ nome: staff.nome }).from(staff).where(eq(staff.id, c.disattivatoDaId)) : [],
  ]);
  const vende = io.ruolo === "ceo" || io.ruolo === "comm";
  const canali = c.canale === CANALE_NON_INDICATO ? [CANALE_NON_INDICATO, ...CANALI_CLIENTE] : CANALI_CLIENTE;

  return (
    <>
      <Testata
        briciole={`Clienti › ${c.nome}`}
        titolo={c.nome}
        indietro="/clienti"
        accanto={
          <>
            <Tag colore={c.tipo === "Azienda" ? "vio" : "blu"}>{c.tipo}</Tag> <StatoCliente cliente={c} />
          </>
        }
      >
        {vende && !c.disattivatoIl && <NuovoPreventivo clienti={[c]} />}
        {io.ruolo === "ceo" && !c.disattivatoIl && (
          <FinestraModulo titolo={`Disattiva ${c.nome}`} bottone="Disattiva cliente" classe="btn dang" azione={disattivaCliente} dati={{ id: c.id }} invia="Disattiva">
            <p className="small mut" style={{ marginTop: 0 }}>
              Il cliente non viene cancellato: resta nello storico con preventivi e ordini, ma non si può scegliere per nuove trattative o preventivi. Serve che non abbia trattative, ordini o preventivi aperti.
            </p>
            <Campo etichetta="Motivo *">
              <textarea className="in" name="motivo" required rows={3} />
            </Campo>
          </FinestraModulo>
        )}
        {io.ruolo === "amm" && !c.disattivatoIl && !inAttesa && (
          <FinestraModulo titolo={`Chiedi di disattivare ${c.nome}`} bottone="Chiedi disattivazione" classe="btn" azione={chiediDisattivazione} dati={{ id: c.id }} invia="Invia al CEO">
            <p className="small mut" style={{ marginTop: 0 }}>
              La richiesta arriva al CEO in Approvazioni. Il cliente resta attivo finché il CEO non approva.
            </p>
            <Campo etichetta="Motivo *">
              <textarea className="in" name="motivo" required rows={3} />
            </Campo>
          </FinestraModulo>
        )}
      </Testata>
      {inAttesa && (
        <div className="alert a-vio" role="status">
          <span>
            <b>{inAttesa.tipo} richiesta al CEO</b> il {istante(inAttesa.creatoIl)}. Motivo: {inAttesa.motivo}
          </span>
        </div>
      )}
      {c.disattivatoIl && (
        <div className="alert a-red" role="status" style={{ justifyContent: "space-between" }}>
          <span>
            <b>Cliente disattivato</b> il {istante(c.disattivatoIl)}
            {disattivatoDa && ` da ${disattivatoDa.nome}`}. Motivo: {c.motivoDisattivazione}
          </span>
          {io.ruolo === "ceo" && (
            <FinestraModulo titolo={`Riattiva ${c.nome}`} bottone="Riattiva" classe="btn sm" azione={riattivaCliente} dati={{ id: c.id }} invia="Riattiva">
              <Campo etichetta="Motivo *">
                <textarea className="in" name="motivo" required rows={3} />
              </Campo>
            </FinestraModulo>
          )}
          {io.ruolo === "comm" && !inAttesa && (
            <FinestraModulo titolo={`Chiedi di riattivare ${c.nome}`} bottone="Chiedi riattivazione" classe="btn sm" azione={chiediRiattivazione} dati={{ id: c.id }} invia="Invia al CEO">
              <p className="small mut" style={{ marginTop: 0 }}>
                La richiesta arriva al CEO in Approvazioni: solo il CEO riattiva un cliente.
              </p>
              <Campo etichetta="Motivo *">
                <textarea className="in" name="motivo" required rows={3} />
              </Campo>
            </FinestraModulo>
          )}
        </div>
      )}
      <BarraCompletezza cliente={c} />
      <div className="grid side2">
        <div className="card">
          <h2>Anagrafica cliente</h2>
          {/* #62: con una versione nuova il modulo riparte dai dati salvati, mai da quelli vecchi */}
          <Modulo key={c.aggiornatoIl.toISOString()} azione={salvaCliente} dati={{ id: c.id, aggiornatoIl: c.aggiornatoIl.toISOString() }}>
            <div className="grid g2">
              <Campo etichetta="Ragione sociale / Nome *">
                <input className="in" name="nome" defaultValue={c.nome} required />
              </Campo>
              <Campo etichetta="Telefono *">
                <input className="in" name="telefono" defaultValue={c.telefono} />
              </Campo>
              <Campo etichetta="Canale di provenienza">
                <Scelta name="canale" voci={canali} defaultValue={c.canale} />
              </Campo>
              <Campo etichetta="Email (per l'invio dei preventivi) *">
                <input className="in" type="email" name="email" defaultValue={c.email} required />
              </Campo>
              <Campo etichetta={c.tipo === "Azienda" ? "Partita IVA *" : "Partita IVA"}>
                <input className="in" name="piva" inputMode="numeric" defaultValue={c.piva} />
              </Campo>
              <Campo etichetta={c.tipo === "Privato" ? "Codice fiscale *" : "Codice fiscale"}>
                <input className="in" name="codiceFiscale" style={{ textTransform: "uppercase" }} defaultValue={c.codiceFiscale} />
              </Campo>
              <Campo etichetta={c.tipo === "Azienda" ? "Codice SDI / PEC *" : "Codice SDI / PEC"}>
                <input className="in" name="sdi" defaultValue={c.sdi} />
              </Campo>
              <Campo etichetta="Indirizzo consegna *">
                <input className="in" name="indirizzo" defaultValue={c.indirizzo} />
              </Campo>
            </div>
            <button type="submit" className="btn pri" style={{ marginTop: 12 }}>
              Salva anagrafica
            </button>
          </Modulo>
          <h2 style={{ marginTop: 20 }}>Storico contatti &amp; note commerciali</h2>
          <Modulo azione={aggiungiNota} dati={{ id: c.id }} svuota className="row nota">
            <input className="in" name="nota" aria-label="Nuova nota" required placeholder="Es. Sentito via email, chiede preventivo con RTX 4070..." style={{ flex: 1 }} />
            <button type="submit" className="btn pri">
              Salva nota
            </button>
          </Modulo>
          <Cronologia voci={note} vuoto="Nessuna nota registrata." />
        </div>
        <div className="card" style={{ alignSelf: "start" }}>
          <h2>Preventivi ({pv.length})</h2>
          {pv.length === 0 && <div className="small mut">Nessun preventivo</div>}
          {pv.map((p) => (
            <div key={p.id} className="chk">
              {puoVedere(io.ruolo, "/preventivi") ? (
                <Link href={`/preventivi/${p.codice}`}>
                  <b>{p.codice}</b>
                </Link>
              ) : (
                <b>{p.codice}</b>
              )}
              <span className="sp" />
              <Stato valore={p.stato} />
            </div>
          ))}
          <h2 style={{ marginTop: 14 }}>Ordini ({od.length})</h2>
          {od.length === 0 && <div className="small mut">Nessun ordine</div>}
          {od.map((o) => (
            <div key={o.id} className="chk">
              {puoVedere(io.ruolo, "/ordini") ? (
                <Link href={`/ordini/${o.codice}`}>
                  <b>{o.codice}</b>
                </Link>
              ) : (
                <b>{o.codice}</b>
              )}
              <span className="sp" />
              <Stato valore={o.stato} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
