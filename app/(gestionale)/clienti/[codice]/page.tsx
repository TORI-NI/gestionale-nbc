import { and, desc, eq, inArray } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archivia, AvvisoArchivio, AvvisoEliminazione, Elimina, Ripristina } from "@/components/archivio";
import { FinestraModulo, Modulo } from "@/components/azioni";
import { BarraCompletezza, Dato, ModificaAnagrafica, ModificaDatiFiscali, RiquadroValutazione, StatoCommerciale } from "@/components/cliente";
import { Link } from "@/components/link";
import { NuovoPreventivo } from "@/components/nuovo-preventivo";
import { Campo, Cronologia, Scelta, Stato, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti, modificheFiscali, ordini, preventivi, staff, storico } from "@/db/schema";
import { nomeStatoPreventivo, puoVedere } from "@/lib/dominio";
import { istante } from "@/lib/formato";
import { decideEliminazioni, puoArchiviare } from "@/lib/permessi-archivio";
import { DATI_FISCALI, type CampoFiscale, puoModificareAnagrafica, puoModificareDatiFiscali } from "@/lib/permessi-commerciali";
import { richiediPersona } from "@/lib/sessione";
import { aggiungiNota, assegnaResponsabileCliente } from "@/server/commerciale";
import { eliminazioniAperte } from "@/server/eliminazioni";
import { valutazioniClienti } from "@/server/esportazioni";
import { trattativeAperte } from "@/server/trattative-aperte";

export const metadata: Metadata = { title: "Cliente" };

export default async function Cliente({ params }: { params: Promise<{ codice: string }> }) {
  const io = await richiediPersona("/clienti");
  const [c] = await db().select().from(clienti).where(eq(clienti.codice, (await params).codice));
  if (!c) notFound();
  // #95: un cliente archiviato lo vede solo il CEO
  if (c.archiviatoIl && io.ruolo !== "ceo") {
    return (
      <>
        <Testata sezione="/clienti" briciole={[[c.nome]]} titolo={c.nome} indietro="/clienti" />
        <div className="alert a-amb" role="status">
          Cliente archiviato il {istante(c.archiviatoIl)}: ora lo gestisce il CEO.
        </div>
      </>
    );
  }
  const [pv, od, note, [responsabile], fiscaliInAttesa, commerciali, [archiviatoDa], eliminazioni, valutazioni] = await Promise.all([
    db().select().from(preventivi).where(eq(preventivi.clienteId, c.id)).orderBy(desc(preventivi.id)),
    db().select().from(ordini).where(eq(ordini.clienteId, c.id)).orderBy(desc(ordini.id)),
    db().select().from(storico).where(eq(storico.clienteId, c.id)).orderBy(desc(storico.creatoIl), desc(storico.id)),
    db().select({ nome: staff.nome }).from(staff).where(eq(staff.id, c.responsabileId)),
    db().select().from(modificheFiscali).where(and(eq(modificheFiscali.clienteId, c.id), eq(modificheFiscali.stato, "In attesa CEO"))),
    io.ruolo === "ceo" ? db().select({ id: staff.id, nome: staff.nome }).from(staff).where(and(eq(staff.attivo, true), inArray(staff.ruolo, ["ceo", "comm"]))) : [],
    c.archiviatoDaId ? db().select({ nome: staff.nome }).from(staff).where(eq(staff.id, c.archiviatoDaId)) : [],
    eliminazioniAperte("Cliente"),
    valutazioniClienti(),
  ]);
  const valutazione = valutazioni.get(c.codice);
  const vende = io.ruolo === "ceo" || io.ruolo === "comm";
  const aperte = vende ? await trattativeAperte(io, c.id) : [];
  // #61: chi può cambiare i dati; gli altri commerciali vedono il cliente e aggiungono note
  const anagrafica = puoModificareAnagrafica(io.ruolo, io.id, c.responsabileId);
  const fiscali = puoModificareDatiFiscali(io.ruolo);
  const daEliminare = eliminazioni.get(String(c.id));
  const decide = decideEliminazioni(io.ruolo);
  const gestisce = puoArchiviare("Cliente", io.ruolo, io.id, c.responsabileId);
  const comune = { tipo: "Cliente", id: c.id, nome: c.nome } as const;

  return (
    <>
      <Testata
        sezione="/clienti"
        briciole={[[c.nome]]}
        titolo={c.nome}
        indietro="/clienti"
        accanto={
          <>
            <Tag colore={c.tipo === "Azienda" ? "vio" : "blu"}>{c.tipo}</Tag> <StatoCommerciale cliente={c} valutazione={valutazione} /> {c.archiviatoIl && <Tag>Archiviato</Tag>}
          </>
        }
      >
        {vende && !c.archiviatoIl && <NuovoPreventivo clienti={[c]} trattative={aperte} />}
        {gestisce && !c.archiviatoIl && <Archivia {...comune} />}
        {decide && c.archiviatoIl && !daEliminare && <Elimina {...comune} decide />}
      </Testata>
      {c.archiviatoIl && daEliminare?.stato !== "Programmata" && (
        <AvvisoArchivio testo="Cliente archiviato" motivo={c.motivoArchivio} il={c.archiviatoIl} da={archiviatoDa?.nome}>
          {decide && <Ripristina {...comune} classe="btn sm" />}
        </AvvisoArchivio>
      )}
      <AvvisoEliminazione eliminazione={daEliminare} nome={c.nome} decide={decide} />
      <BarraCompletezza cliente={c} />
      <div className="grid side2">
        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card">
            <div className="row testa">
              <h2>Anagrafica</h2>
              {anagrafica ? <ModificaAnagrafica c={c} /> : <span className="small mut">Cliente di un altro commerciale: puoi consultarlo e aggiungere note.</span>}
            </div>
            <dl className="dati">
              <dt>Telefono</dt>
              <dd>
                <Dato cliente={c} campo="telefono" href={`tel:${c.telefono.replace(/[^+\d]/g, "")}`} />
              </dd>
              <dt>Email</dt>
              <dd>
                <Dato cliente={c} campo="email" href={`mailto:${c.email}`} />
              </dd>
              <dt>Indirizzo di consegna</dt>
              <dd>
                <Dato cliente={c} campo="indirizzo" />
              </dd>
              <dt>Canale di provenienza</dt>
              <dd>{c.canale}</dd>
              <dt>Commerciale di riferimento</dt>
              <dd className="row">
                {responsabile?.nome}
                {io.ruolo === "ceo" && (
                  <FinestraModulo titolo={`Commerciale di ${c.nome}`} bottone="Cambia commerciale" classe="collegamento small" azione={assegnaResponsabileCliente} dati={{ id: c.id }} invia="Conferma">
                    <Campo etichetta="Nuovo commerciale *">
                      <Scelta name="responsabileId" voci={commerciali.map((p) => ({ valore: p.id, testo: p.nome }))} defaultValue={c.responsabileId} />
                    </Campo>
                  </FinestraModulo>
                )}
              </dd>
            </dl>
          </div>
          <div className="card">
            <div className="row testa">
              <h2>Dati fiscali</h2>
              {fiscali ? <ModificaDatiFiscali c={c} /> : <span className="small mut">Li modifica l&apos;Amministrazione.</span>}
            </div>
            {fiscaliInAttesa.map((m) => (
              <div key={m.id} className="alert a-vio" role="status">
                <span>
                  <b>{DATI_FISCALI[m.campo as CampoFiscale]}</b>: cambio da «{m.prima || "vuoto"}» a «{m.nuovo}» in attesa del CEO (il cliente ha già ordini).
                </span>
              </div>
            ))}
            <dl className="dati">
              <dt>Partita IVA</dt>
              <dd>
                <Dato cliente={c} campo="piva" />
              </dd>
              <dt>Codice fiscale</dt>
              <dd>
                <Dato cliente={c} campo="codiceFiscale" />
              </dd>
              <dt>Codice SDI / PEC</dt>
              <dd>
                <Dato cliente={c} campo="sdi" />
              </dd>
            </dl>
          </div>
          <div className="card">
            <h2>Storico contatti &amp; note commerciali</h2>
            <Modulo azione={aggiungiNota} dati={{ id: c.id }} svuota className="row nota">
              <input className="in" name="nota" aria-label="Nuova nota" required placeholder="Es. Sentito via email, chiede preventivo con RTX 4070..." style={{ flex: 1 }} />
              <button type="submit" className="btn pri">
                Salva nota
              </button>
            </Modulo>
            <Cronologia voci={note} vuoto="Nessuna nota registrata." />
          </div>
        </div>
        <div className="grid" style={{ alignSelf: "start" }}>
          <RiquadroValutazione valutazione={valutazione} />
          <div className="card">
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
                <Stato valore={p.stato} testo={nomeStatoPreventivo(p.stato)} />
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
      </div>
    </>
  );
}
