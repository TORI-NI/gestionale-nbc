import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archivia, AvvisoArchivio, AvvisoEliminazione, Elimina, Ripristina } from "@/components/archivio";
import { CampoAuto, FinestraModulo, Modulo, Pulsante } from "@/components/azioni";
import { Icona } from "@/components/icona";
import { AnagraficaIncompleta } from "@/components/cliente";
import { Link } from "@/components/link";
import { DettaglioScadenza } from "@/components/scadenza";
import { Campo, Cronologia, Scelta, Stato, Tag, Testata } from "@/components/ui";
import { VocePersonalizzata } from "@/components/voce";
import { db } from "@/db";
import { articoli, clienti, preventivi, preventivoRighe, richiesteProroga, staff, storico } from "@/db/schema";
import { FASI, SOGLIA_SCONTO, nomeStatoPreventivo, puoVedere, subtotale, totali } from "@/lib/dominio";
import { euro, giorno, oggi } from "@/lib/formato";
import { decideEliminazioni, puoArchiviare } from "@/lib/permessi-archivio";
import { SOLO_CONSULTAZIONE, puoModificarePreventivo, scaduto } from "@/lib/permessi-commerciali";
import { richiediPersona } from "@/lib/sessione";
import { accettaPreventivo, aggiungiNotaPreventivo, clienteRifiuta, aggiungiVoce, assegnaResponsabilePreventivo, confermaPreventivo, decidiPreventivo, duplicaPreventivo, rimuoviVoce, salvaModello, salvaVoce, segnaInviato } from "@/server/commerciale";
import { eliminazioniAperte } from "@/server/eliminazioni";

export const metadata: Metadata = { title: "Preventivo" };

export default async function Preventivo({ params }: { params: Promise<{ codice: string }> }) {
  const io = await richiediPersona("/preventivi");
  const p = await db().query.preventivi.findFirst({
    where: eq(preventivi.codice, (await params).codice),
    with: { cliente: true, responsabile: { columns: { nome: true } }, trattativa: true, archiviatoDa: { columns: { nome: true } }, righe: { orderBy: asc(preventivoRighe.id) }, storico: { orderBy: [desc(storico.creatoIl), desc(storico.id)] } },
  });
  if (!p) notFound();

  const vende = puoVedere(io.ruolo, "/clienti");
  // #61: solo il responsabile o il CEO; gli altri commerciali lo consultano
  const affidato = puoModificarePreventivo(io.ruolo, io.id, p.responsabileId);
  // un preventivo in archivio si consulta soltanto, finché non viene ripristinato
  const suo = affidato && !p.archiviatoIl;
  const gestisce = puoArchiviare("Preventivo", io.ruolo, io.id, p.responsabileId);
  const comune = { tipo: "Preventivo", id: p.id, nome: p.codice } as const;
  const modificabile = suo && (p.stato === "Bozza" || p.stato === "Rifiutato");
  const scadutoOra = p.stato === "Inviato" && scaduto(p.scadenza, oggi());
  const [[proroga], commerciali, eliminazioni] = await Promise.all([
    db().select().from(richiesteProroga).where(and(eq(richiesteProroga.preventivoId, p.id), eq(richiesteProroga.stato, "In attesa CEO"))),
    io.ruolo === "ceo" ? db().select({ id: staff.id, nome: staff.nome }).from(staff).where(and(eq(staff.attivo, true), inArray(staff.ruolo, ["ceo", "comm"]))) : [],
    eliminazioniAperte("Preventivo"),
  ]);
  const daEliminare = eliminazioni.get(String(p.id));
  const decide = decideEliminazioni(io.ruolo);
  const elencoClienti = vende ? await db().select({ id: clienti.id, nome: clienti.nome, chiuso: sql<boolean>`${clienti.archiviatoIl} is not null` }).from(clienti).orderBy(asc(clienti.nome)) : [];
  const catalogo = modificabile ? await db().select().from(articoli).where(eq(articoli.attivo, true)).orderBy(asc(articoli.tipo), asc(articoli.nome)) : [];
  const t = totali(p.righe);
  const oltre = t.scontoMassimo > SOGLIA_SCONTO;

  return (
    <>
      <Testata
        sezione="/preventivi"
        briciole={[[p.codice]]}
        titolo={`${p.codice} · ${p.cliente.nome}`}
        indietro="/preventivi"
        accanto={
          <>
            <Stato valore={p.stato} testo={nomeStatoPreventivo(p.stato)} />
            <Tag>v{p.versione}</Tag>
            {p.archiviatoIl && <Tag>Archiviato</Tag>}
          </>
        }
      >
        {modificabile && (
          <Pulsante azione={confermaPreventivo} dati={{ id: p.id }} classe="btn pri">
            Conferma preventivo
          </Pulsante>
        )}
        {p.stato === "In approvazione CEO" && io.ruolo === "ceo" && !p.archiviatoIl && (
          <>
            <Pulsante azione={decidiPreventivo} dati={{ id: p.id, esito: "Approvato" }} classe="btn ok">
              Approva
            </Pulsante>
            <Pulsante azione={decidiPreventivo} dati={{ id: p.id, esito: "Rifiutato" }} classe="btn dang">
              Rifiuta
            </Pulsante>
          </>
        )}
        {p.stato === "Approvato" && suo && (
          <Pulsante azione={segnaInviato} dati={{ id: p.id }} classe="btn pri" icona="mail">
            Segna inviato via Email
          </Pulsante>
        )}
        {p.stato === "Inviato" && suo && !scadutoOra && (
          <Pulsante azione={accettaPreventivo} dati={{ id: p.id }} classe="btn ok" icona="check">
            Cliente ha accettato → Crea Ordine
          </Pulsante>
        )}
        {p.stato === "Inviato" && suo && (
          <FinestraModulo titolo={`Il cliente non accetta ${p.codice}`} bottone="Il cliente rifiuta" classe="btn dang" azione={clienteRifiuta} dati={{ id: p.id }} invia="Segna come non accettato">
            <p className="small mut nota">Il preventivo si chiude e non si modifica più. Se la trattativa collegata non ha altri preventivi in corso, passa a «Persa».</p>
            <Campo etichetta="Motivo *">
              <input className="in" name="motivo" required maxLength={500} placeholder="Es. Ha scelto un fornitore più economico" />
            </Campo>
          </FinestraModulo>
        )}
        <a className="btn" href={`/stampa/preventivi/${p.codice}`} target="_blank">
          <Icona nome="print" /> Stampa / PDF
        </a>
      </Testata>
      {p.archiviatoIl && daEliminare?.stato !== "Programmata" && (
        <AvvisoArchivio testo="Preventivo archiviato" motivo={p.motivoArchivio} il={p.archiviatoIl} da={p.archiviatoDa?.nome}>
          {gestisce && <Ripristina {...comune} classe="btn sm" />}
        </AvvisoArchivio>
      )}
      <AvvisoEliminazione eliminazione={daEliminare} nome={p.codice} decide={decide} />
      {(modificabile || p.stato === "Approvato" || (p.cliente.tipo === "Privato" && !p.archiviatoIl)) && <AnagraficaIncompleta cliente={p.cliente} />}
      {io.ruolo === "comm" && !affidato && <div className="alert a-amb">{SOLO_CONSULTAZIONE}</div>}
      {scadutoOra && (
        <div className="alert a-red" role="status">
          <span>
            <b>Preventivo scaduto il {giorno(p.scadenza!)}:</b> non si può registrare l&apos;accettazione. Chiedi al CEO di prorogarlo da «Modifica scadenza».
          </span>
        </div>
      )}
      {proroga && (
        <div className="alert a-vio" role="status">
          <span>
            <b>Proroga al {giorno(proroga.scadenzaNuova)}</b> in attesa del CEO{proroga.motivo && `. Motivo: ${proroga.motivo}`}
          </span>
        </div>
      )}
      {p.stato === "In approvazione CEO" && (
        <div className="alert a-amb">
          <span>
            <b>In attesa del CEO:</b> sconto massimo applicato {t.scontoMassimo}% (oltre la soglia dell&apos;{SOGLIA_SCONTO}%).
          </span>
        </div>
      )}
      {modificabile && oltre && io.ruolo !== "ceo" && (
        <div className="alert a-amb">Con sconto oltre l&apos;{SOGLIA_SCONTO}% il preventivo passerà prima al CEO per l&apos;autorizzazione finale.</div>
      )}

      <div className="pv">
        <section className="card p0 scorri voci" aria-label="Voci del preventivo">
          <div className="capo">
            <h2>{p.titolo}</h2>
            <span className="small mut">{p.righe.length === 1 ? "1 voce" : `${p.righe.length} voci`}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th>Voce</th>
                <th className="n">Q.tà</th>
                <th className="n">Prezzo unit.</th>
                <th className="n">Sconto %</th>
                <th className="n">Subtotale</th>
                {modificabile && <th aria-label="Rimuovi" />}
              </tr>
            </thead>
            <tbody>
              {p.righe.length === 0 && (
                <tr>
                  <td colSpan={6} className="empty">
                    {modificabile ? "Nessuna voce: aggiungine una dal catalogo o scrivila a mano qui sotto." : "Nessuna voce."}
                  </td>
                </tr>
              )}
              {p.righe.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.descrizione}</b>
                    <div className="small mut">
                      {r.articoloCodice ?? `Voce personalizzata · ${r.servizio ? "servizio" : "prodotto"}`}
                      {modificabile && !r.articoloCodice && (
                        <>
                          {" · "}
                          <VocePersonalizzata preventivoId={p.id} riga={r} />
                        </>
                      )}
                    </div>
                  </td>
                  <td className="n" data-nome="Quantità">
                    {modificabile ? (
                      <CampoAuto azione={salvaVoce} dati={{ id: p.id, rigaId: r.id, aggiornatoIl: r.aggiornatoIl.toISOString() }} nome="qty" valore={r.qty} etichetta={`Quantità di ${r.descrizione}`} className="in stretto" type="number" min="1" />
                    ) : (
                      r.qty
                    )}
                  </td>
                  <td className="n" data-nome="Prezzo unitario">
                    {euro(r.prezzo)}
                  </td>
                  <td className="n" data-nome="Sconto %">
                    {modificabile ? (
                      <CampoAuto azione={salvaVoce} dati={{ id: p.id, rigaId: r.id, aggiornatoIl: r.aggiornatoIl.toISOString() }} nome="sconto" valore={r.sconto} etichetta={`Sconto su ${r.descrizione}`} className="in stretto" type="number" min="0" max="50" step="0.5" />
                    ) : (
                      `${r.sconto}%`
                    )}
                  </td>
                  <td className="n" data-nome="Subtotale">
                    <b>{euro(subtotale(r))}</b>
                  </td>
                  {modificabile && (
                    <td className="n togli">
                      <Pulsante azione={rimuoviVoce} dati={{ id: p.id, rigaId: r.id }} classe="btn sm">
                        <span aria-label={`Rimuovi ${r.descrizione}`}>×</span>
                      </Pulsante>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {modificabile && (
            <div className="aggiungi">
              <Modulo azione={aggiungiVoce} dati={{ id: p.id }} className="row">
                <Scelta name="codice" aria-label="Articolo del catalogo da aggiungere" voci={catalogo.map((a) => ({ valore: a.codice, testo: `${a.nome} (${euro(a.prezzo)})` }))} />
                <button type="submit" className="btn">
                  + Dal catalogo
                </button>
              </Modulo>
              <VocePersonalizzata preventivoId={p.id} />
            </div>
          )}
        </section>

        <aside>
          <section className="card" aria-label="Riepilogo economico">
            <div className="lab">Totale preventivo, IVA inclusa</div>
            <div className="kpi">{euro(t.totale)}</div>
            <dl className="dati conti">
              <dt>Imponibile</dt>
              <dd>{euro(t.netto)}</dd>
              <dt>IVA 22%</dt>
              <dd>{euro(t.iva)}</dd>
              {vende && (
                <>
                  <dt>Margine stimato</dt>
                  {t.netto > 0 ? <dd className={t.margine < 15 ? "ko-i" : "ok-i"}>{t.margine.toFixed(1)}%</dd> : <dd className="mut">—</dd>}
                </>
              )}
            </dl>
          </section>
          <section className="card">
            <h2>Dettagli</h2>
            <dl className="dati">
              <dt>Cliente</dt>
              <dd>{vende ? <Link href={`/clienti/${p.cliente.codice}`}>{p.cliente.nome}</Link> : p.cliente.nome}</dd>
              {puoVedere(io.ruolo, "/trattative") && (
                <>
                  <dt>Trattativa</dt>
                  <dd>
                    {p.trattativa ? (
                      <>
                        <Link href={p.trattativa.archiviatoIl ? "/trattative?tab=archiviate" : `/trattative?scheda=${p.trattativa.id}`}>{p.trattativa.titolo}</Link>
                        <div className="small mut">
                          {FASI.find((f) => f.id === p.trattativa?.fase)?.nome}
                          {p.trattativa.archiviatoIl && " · in archivio"}
                        </div>
                      </>
                    ) : (
                      <>
                        Nessuna
                        <div className="small mut">Si collega dalla finestra della trattativa</div>
                      </>
                    )}
                  </dd>
                </>
              )}
              <dt>Responsabile</dt>
              <dd>
                {p.responsabile.nome}{" "}
                {io.ruolo === "ceo" && p.stato !== "Accettato" && !p.archiviatoIl && (
                  <FinestraModulo titolo="Cambia responsabile" sotto={p.codice} bottone="Cambia" nomeAccessibile={`Cambia responsabile di ${p.codice}`} classe="collegamento" azione={assegnaResponsabilePreventivo} dati={{ id: p.id }} invia="Conferma">
                    <Campo etichetta="Nuovo responsabile *">
                      <Scelta name="responsabileId" voci={commerciali.map((s) => ({ valore: s.id, testo: s.nome }))} defaultValue={p.responsabileId} />
                    </Campo>
                  </FinestraModulo>
                )}
              </dd>
              <dt>Scadenza</dt>
              <dd>
                <DettaglioScadenza p={p} modificabile={suo && p.stato !== "Accettato"} />
              </dd>
            </dl>
          </section>
          {(vende || gestisce) && (
            <section className="card">
              <h2>Altre operazioni</h2>
              <div className="row" style={{ gap: 8 }}>
                {vende && (
                  <FinestraModulo
                    titolo={`Duplica ${p.codice}`}
                    bottone="Duplica"
                    classe="btn sm"
                    nomeAccessibile={`Duplica il preventivo ${p.codice} in una nuova bozza`}
                    azione={duplicaPreventivo}
                    dati={{ id: p.id }}
                    invia="Crea bozza"
                  >
                    <p className="nota">Si crea una nuova bozza con un codice nuovo e le stesse voci, quantità e sconti. Questo preventivo non cambia.</p>
                    <div className="grid g2">
                      <Campo etichetta="Cliente">
                        <Scelta name="clienteId" defaultValue={p.clienteId} voci={elencoClienti.filter((c) => !c.chiuso || c.id === p.clienteId).map((c) => ({ valore: c.id, testo: c.nome }))} />
                      </Campo>
                      <Campo etichetta="Titolo proposta">
                        <input className="in" name="titolo" required maxLength={200} defaultValue={p.titolo} />
                      </Campo>
                    </div>
                    <label className="small" style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 10, cursor: "pointer" }}>
                      <input type="checkbox" name="aggiornaPrezzi" value="1" defaultChecked /> Aggiorna prezzi e costi al listino attuale (le voci personalizzate restano uguali)
                    </label>
                  </FinestraModulo>
                )}
                {vende && p.righe.length > 0 && (
                  <FinestraModulo
                    titolo={`Salva ${p.codice} come modello`}
                    bottone="Salva come modello"
                    classe="btn sm"
                    nomeAccessibile={`Salva le voci del preventivo ${p.codice} come modello riutilizzabile`}
                    azione={salvaModello}
                    dati={{ id: p.id }}
                    invia="Salva modello"
                  >
                    <p className="nota">Si salvano articoli, quantità e sconti. Quando userai il modello, prezzi e descrizioni saranno quelli del listino di quel giorno; le voci personalizzate restano come sono adesso.</p>
                    <Campo etichetta="Nome del modello">
                      <input className="in" name="nome" required maxLength={80} placeholder="Es. PC gaming base" />
                    </Campo>
                    <div style={{ marginTop: 10 }}>
                      <Campo etichetta="Descrizione (facoltativa)">
                        <input className="in" name="descrizione" maxLength={300} placeholder="Per chi è pensato, note…" />
                      </Campo>
                    </div>
                  </FinestraModulo>
                )}
                {gestisce && !p.archiviatoIl && p.stato !== "In approvazione CEO" && <Archivia {...comune} classe="btn sm" />}
                {gestisce && !daEliminare && <Elimina {...comune} classe="btn sm" decide={decide} />}
              </div>
            </section>
          )}
        </aside>

        <section className="card storico">
          <h2>Storico &amp; richieste modifica</h2>
          {vende && (
            <Modulo azione={aggiungiNotaPreventivo} dati={{ id: p.id }} svuota className="row nota">
              <input className="in" name="nota" aria-label="Nuova nota" required maxLength={1000} placeholder="Es. Il cliente chiede di aspettare fine mese..." style={{ flex: 1 }} />
              <button type="submit" className="btn pri">
                Salva nota
              </button>
            </Modulo>
          )}
          <Cronologia voci={p.storico} />
        </section>
      </div>
    </>
  );
}
