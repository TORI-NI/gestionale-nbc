import { and, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Archivia, AvvisoArchivio, AvvisoEliminazione, Elimina, Ripristina } from "@/components/archivio";
import { FinestraModulo, Modulo } from "@/components/azioni";
import { BarraCompletezza, StatoCliente } from "@/components/cliente";
import { NuovoPreventivo } from "@/components/nuovo-preventivo";
import { Campo, Cronologia, Scelta, Stato, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti, modificheFiscali, ordini, preventivi, richiesteCliente, staff, storico } from "@/db/schema";
import { CANALE_NON_INDICATO, CANALI_CLIENTE, puoVedere } from "@/lib/dominio";
import { istante } from "@/lib/formato";
import { decideEliminazioni, puoArchiviare } from "@/lib/permessi-archivio";
import { DATI_FISCALI, type CampoFiscale, puoModificareAnagrafica, puoModificareDatiFiscali } from "@/lib/permessi-commerciali";
import { richiediPersona } from "@/lib/sessione";
import {
  aggiungiNota,
  assegnaResponsabileCliente,
  chiediDisattivazione,
  chiediRiattivazione,
  disattivaCliente,
  riattivaCliente,
  salvaAnagrafica,
  salvaDatiFiscali,
} from "@/server/commerciale";
import { eliminazioniAperte } from "@/server/eliminazioni";
import { trattativeAperte } from "@/server/trattative-aperte";

export const metadata: Metadata = { title: "Cliente" };

export default async function Cliente({ params }: { params: Promise<{ codice: string }> }) {
  const io = await richiediPersona("/clienti");
  const [c] = await db().select().from(clienti).where(eq(clienti.codice, (await params).codice));
  if (!c) notFound();
  const [pv, od, note, [inAttesa], [disattivatoDa], [responsabile], fiscaliInAttesa, commerciali, [archiviatoDa], eliminazioni] = await Promise.all([
    db().select().from(preventivi).where(eq(preventivi.clienteId, c.id)).orderBy(desc(preventivi.id)),
    db().select().from(ordini).where(eq(ordini.clienteId, c.id)).orderBy(desc(ordini.id)),
    db().select().from(storico).where(eq(storico.clienteId, c.id)).orderBy(desc(storico.creatoIl), desc(storico.id)),
    db()
      .select()
      .from(richiesteCliente)
      .where(and(eq(richiesteCliente.clienteId, c.id), eq(richiesteCliente.stato, "In attesa CEO"))),
    c.disattivatoDaId ? db().select({ nome: staff.nome }).from(staff).where(eq(staff.id, c.disattivatoDaId)) : [],
    db().select({ nome: staff.nome }).from(staff).where(eq(staff.id, c.responsabileId)),
    db().select().from(modificheFiscali).where(and(eq(modificheFiscali.clienteId, c.id), eq(modificheFiscali.stato, "In attesa CEO"))),
    io.ruolo === "ceo" ? db().select({ id: staff.id, nome: staff.nome }).from(staff).where(and(eq(staff.attivo, true), inArray(staff.ruolo, ["ceo", "comm"]))) : [],
    c.archiviatoDaId ? db().select({ nome: staff.nome }).from(staff).where(eq(staff.id, c.archiviatoDaId)) : [],
    eliminazioniAperte("Cliente"),
  ]);
  const vende = io.ruolo === "ceo" || io.ruolo === "comm";
  const aperte = vende ? await trattativeAperte(io, c.id) : [];
  // #61: chi può cambiare i dati; gli altri commerciali vedono il cliente e aggiungono note
  const anagrafica = puoModificareAnagrafica(io.ruolo, io.id, c.responsabileId);
  const fiscali = puoModificareDatiFiscali(io.ruolo);
  const daEliminare = eliminazioni.get(String(c.id));
  const decide = decideEliminazioni(io.ruolo);
  const gestisce = puoArchiviare("Cliente", io.ruolo, io.id, c.responsabileId);
  const comune = { tipo: "Cliente", id: c.id, nome: c.nome } as const;
  const canali = c.canale === CANALE_NON_INDICATO ? [CANALE_NON_INDICATO, ...CANALI_CLIENTE] : CANALI_CLIENTE;

  return (
    <>
      <Testata
        briciole={`Clienti › ${c.nome}`}
        titolo={c.nome}
        indietro="/clienti"
        accanto={
          <>
            <Tag colore={c.tipo === "Azienda" ? "vio" : "blu"}>{c.tipo}</Tag> <StatoCliente cliente={c} /> {c.archiviatoIl && <Tag>Archiviato</Tag>}
          </>
        }
      >
        {vende && !c.disattivatoIl && !c.archiviatoIl && <NuovoPreventivo clienti={[c]} trattative={aperte} />}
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
        {gestisce && !c.archiviatoIl && <Archivia {...comune} />}
        {gestisce && !daEliminare && <Elimina {...comune} decide={decide} />}
      </Testata>
      {c.archiviatoIl && daEliminare?.stato !== "Programmata" && (
        <AvvisoArchivio testo="Cliente archiviato" motivo={c.motivoArchivio} il={c.archiviatoIl} da={archiviatoDa?.nome}>
          {gestisce && <Ripristina {...comune} classe="btn sm" />}
        </AvvisoArchivio>
      )}
      <AvvisoEliminazione eliminazione={daEliminare} nome={c.nome} decide={decide} />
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
          <div className="row" style={{ justifyContent: "space-between" }}>
            <h2 style={{ margin: 0 }}>Anagrafica cliente</h2>
            <span className="small">
              Commerciale di riferimento: <b>{responsabile?.nome}</b>{" "}
              {io.ruolo === "ceo" && (
                <FinestraModulo titolo={`Commerciale di ${c.nome}`} bottone="Cambia commerciale" classe="btn sm" azione={assegnaResponsabileCliente} dati={{ id: c.id }} invia="Conferma">
                  <Campo etichetta="Nuovo commerciale *">
                    <Scelta name="responsabileId" voci={commerciali.map((p) => ({ valore: p.id, testo: p.nome }))} defaultValue={c.responsabileId} />
                  </Campo>
                </FinestraModulo>
              )}
            </span>
          </div>
          {!anagrafica && <p className="small mut">Cliente di un altro commerciale: puoi consultarlo e aggiungere note, non cambiarne i dati.</p>}
          <Modulo key={`anagrafica-${c.aggiornatoIl.toISOString()}`} azione={salvaAnagrafica} dati={{ id: c.id, aggiornatoIl: c.aggiornatoIl.toISOString() }}>
            <fieldset disabled={!anagrafica} className="grid g2" style={{ border: 0, padding: 0, margin: "12px 0 0", minWidth: 0 }}>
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
              <Campo etichetta="Indirizzo consegna *">
                <input className="in" name="indirizzo" defaultValue={c.indirizzo} />
              </Campo>
            </fieldset>
            {anagrafica && (
              <button type="submit" className="btn pri" style={{ marginTop: 12 }}>
                Salva anagrafica
              </button>
            )}
          </Modulo>
          <h2 style={{ marginTop: 20 }}>Dati fiscali</h2>
          {!fiscali && <p className="small mut">I dati fiscali li modifica l&apos;Amministrazione.</p>}
          {fiscaliInAttesa.map((m) => (
            <div key={m.id} className="alert a-vio" role="status">
              <span>
                <b>{DATI_FISCALI[m.campo as CampoFiscale]}</b>: cambio da «{m.prima || "vuoto"}» a «{m.nuovo}» in attesa del CEO (il cliente ha già ordini).
              </span>
            </div>
          ))}
          <Modulo key={`fiscali-${c.aggiornatoIl.toISOString()}`} azione={salvaDatiFiscali} dati={{ id: c.id, aggiornatoIl: c.aggiornatoIl.toISOString() }}>
            <fieldset disabled={!fiscali} className="grid g2" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <Campo etichetta={c.tipo === "Azienda" ? "Partita IVA *" : "Partita IVA"}>
                <input className="in" name="piva" inputMode="numeric" defaultValue={c.piva} />
              </Campo>
              <Campo etichetta={c.tipo === "Privato" ? "Codice fiscale *" : "Codice fiscale"}>
                <input className="in" name="codiceFiscale" style={{ textTransform: "uppercase" }} defaultValue={c.codiceFiscale} />
              </Campo>
              <Campo etichetta={c.tipo === "Azienda" ? "Codice SDI / PEC *" : "Codice SDI / PEC"}>
                <input className="in" name="sdi" defaultValue={c.sdi} />
              </Campo>
            </fieldset>
            {fiscali && (
              <button type="submit" className="btn pri" style={{ marginTop: 12 }}>
                Salva dati fiscali
              </button>
            )}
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
              {p.archiviatoIl && <Tag>Archiviato</Tag>}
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
