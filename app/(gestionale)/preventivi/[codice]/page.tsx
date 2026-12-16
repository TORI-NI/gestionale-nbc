import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archivia, AvvisoArchivio, AvvisoEliminazione, Elimina, Ripristina } from "@/components/archivio";
import { CampoAuto, FinestraModulo, Modulo, Pulsante } from "@/components/azioni";
import { Icona } from "@/components/icona";
import { AnagraficaIncompleta } from "@/components/cliente";
import { RiquadroScadenza } from "@/components/scadenza";
import { Campo, Cronologia, Scelta, Stato, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { articoli, clienti, preventivi, preventivoRighe, richiesteProroga, staff, storico } from "@/db/schema";
import { FASI, SOGLIA_SCONTO, puoVedere, subtotale, totali } from "@/lib/dominio";
import { euro, giorno, oggi } from "@/lib/formato";
import { decideEliminazioni, puoArchiviare } from "@/lib/permessi-archivio";
import { SOLO_CONSULTAZIONE, puoModificarePreventivo, scaduto } from "@/lib/permessi-commerciali";
import { richiediPersona } from "@/lib/sessione";
import { accettaPreventivo, aggiungiVoce, assegnaResponsabilePreventivo, confermaPreventivo, decidiPreventivo, duplicaPreventivo, rimuoviVoce, salvaModello, salvaVoce, segnaInviato } from "@/server/commerciale";
import { eliminazioniAperte } from "@/server/eliminazioni";

export const metadata: Metadata = { title: "Preventivo" };

export default async function Preventivo({ params }: { params: Promise<{ codice: string }> }) {
  const io = await richiediPersona("/preventivi");
  const p = await db().query.preventivi.findFirst({
    where: eq(preventivi.codice, (await params).codice),
    with: { cliente: true, trattativa: { columns: { titolo: true, fase: true } }, responsabile: { columns: { nome: true } }, archiviatoDa: { columns: { nome: true } }, righe: { orderBy: asc(preventivoRighe.id) }, storico: { orderBy: [desc(storico.creatoIl), desc(storico.id)] } },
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
  const elencoClienti = vende ? await db().select({ id: clienti.id, nome: clienti.nome, chiuso: sql<boolean>`${clienti.disattivatoIl} is not null or ${clienti.archiviatoIl} is not null` }).from(clienti).orderBy(asc(clienti.nome)) : [];
  const catalogo = modificabile ? await db().select().from(articoli).where(eq(articoli.attivo, true)).orderBy(asc(articoli.tipo), asc(articoli.nome)) : [];
  const t = totali(p.righe);
  const oltre = t.scontoMassimo > SOGLIA_SCONTO;

  return (
    <>
      <Testata
        briciole={`Preventivi › ${p.codice}`}
        titolo={`${p.codice} · ${p.cliente.nome}`}
        indietro="/preventivi"
        sotto={p.trattativa ? `Trattativa: ${p.trattativa.titolo} · ${FASI.find((f) => f.id === p.trattativa!.fase)?.nome ?? p.trattativa.fase}` : undefined}
        accanto={
          <>
            <Stato valore={p.stato} />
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
        {vende && (
          <FinestraModulo
            titolo={`Duplica ${p.codice}`}
            bottone="Duplica"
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
              <input type="checkbox" name="aggiornaPrezzi" value="1" defaultChecked /> Aggiorna prezzi e costi al listino attuale
            </label>
          </FinestraModulo>
        )}
        {vende && p.righe.length > 0 && (
          <FinestraModulo
            titolo={`Salva ${p.codice} come modello`}
            bottone="Salva come modello"
            nomeAccessibile={`Salva le voci del preventivo ${p.codice} come modello riutilizzabile`}
            azione={salvaModello}
            dati={{ id: p.id }}
            invia="Salva modello"
          >
            <p className="nota">Si salvano articoli, quantità e sconti. Quando userai il modello, prezzi e descrizioni saranno quelli del listino di quel giorno.</p>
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
        <a className="btn" href={`/stampa/preventivi/${p.codice}`} target="_blank">
          <Icona nome="print" /> Stampa / PDF
        </a>
        {gestisce && !p.archiviatoIl && p.stato !== "In approvazione CEO" && <Archivia {...comune} />}
        {gestisce && !daEliminare && <Elimina {...comune} decide={decide} />}
      </Testata>
      {p.archiviatoIl && daEliminare?.stato !== "Programmata" && (
        <AvvisoArchivio testo="Preventivo archiviato" motivo={p.motivoArchivio} il={p.archiviatoIl} da={p.archiviatoDa?.nome}>
          {gestisce && <Ripristina {...comune} classe="btn sm" />}
        </AvvisoArchivio>
      )}
      <AvvisoEliminazione eliminazione={daEliminare} nome={p.codice} decide={decide} />
      {(modificabile || p.stato === "Approvato") && <AnagraficaIncompleta cliente={p.cliente} perPreventivo />}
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
      <div className="small" style={{ marginBottom: 10 }}>
        Responsabile: <b>{p.responsabile.nome}</b>{" "}
        {io.ruolo === "ceo" && p.stato !== "Accettato" && !p.archiviatoIl && (
          <FinestraModulo titolo={`Responsabile di ${p.codice}`} bottone="Cambia commerciale" classe="btn sm" azione={assegnaResponsabilePreventivo} dati={{ id: p.id }} invia="Conferma">
            <Campo etichetta="Nuovo responsabile *">
              <Scelta name="responsabileId" voci={commerciali.map((s) => ({ valore: s.id, testo: s.nome }))} defaultValue={p.responsabileId} />
            </Campo>
          </FinestraModulo>
        )}
      </div>
      <RiquadroScadenza p={p} modificabile={suo && p.stato !== "Accettato"} />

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

      <div className="card p0 scorri" style={{ marginBottom: 14 }}>
        <table>
          <thead>
            <tr>
              <th>Articolo o servizio</th>
              <th className="n">Q.tà</th>
              <th className="n">Prezzo unit.</th>
              <th className="n">Sconto %</th>
              <th className="n">Subtotale</th>
              {modificabile && <th />}
            </tr>
          </thead>
          <tbody>
            {p.righe.length === 0 && (
              <tr>
                <td colSpan={6} className="empty">
                  Nessuna voce: aggiungine una dal catalogo.
                </td>
              </tr>
            )}
            {p.righe.map((r) => (
              <tr key={r.id}>
                <td>
                  <b>{r.descrizione}</b>
                  <div className="small mut">{r.articoloCodice}</div>
                </td>
                <td className="n">
                  {modificabile ? (
                    <CampoAuto azione={salvaVoce} dati={{ id: p.id, rigaId: r.id, aggiornatoIl: r.aggiornatoIl.toISOString() }} nome="qty" valore={r.qty} etichetta={`Quantità di ${r.descrizione}`} className="in stretto" type="number" min="1" />
                  ) : (
                    r.qty
                  )}
                </td>
                <td className="n">{euro(r.prezzo)}</td>
                <td className="n">
                  {modificabile ? (
                    <CampoAuto azione={salvaVoce} dati={{ id: p.id, rigaId: r.id, aggiornatoIl: r.aggiornatoIl.toISOString() }} nome="sconto" valore={r.sconto} etichetta={`Sconto su ${r.descrizione}`} className="in stretto" type="number" min="0" max="50" step="0.5" />
                  ) : (
                    `${r.sconto}%`
                  )}
                </td>
                <td className="n">
                  <b>{euro(subtotale(r))}</b>
                </td>
                {modificabile && (
                  <td className="n">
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
          <Modulo azione={aggiungiVoce} dati={{ id: p.id }} className="row">
            <div className="row" style={{ padding: 12, width: "100%" }}>
              <Scelta name="codice" aria-label="Voce da aggiungere" style={{ maxWidth: 420 }} voci={catalogo.map((a) => ({ valore: a.codice, testo: `${a.nome} (${euro(a.prezzo)})` }))} />
              <button type="submit" className="btn">
                + Aggiungi voce
              </button>
            </div>
          </Modulo>
        )}
      </div>

      <div className="grid side2">
        <div className="card">
          <h2>Storico &amp; richieste modifica</h2>
          <Cronologia voci={p.storico} />
        </div>
        <div className="card" style={{ alignSelf: "start" }}>
          <h2>Riepilogo economico</h2>
          <table>
            <tbody>
              <tr>
                <td>Imponibile netto</td>
                <td className="n">
                  <b>{euro(t.netto)}</b>
                </td>
              </tr>
              <tr>
                <td>IVA 22%</td>
                <td className="n">{euro(t.iva)}</td>
              </tr>
              <tr>
                <td>
                  <b>Totale preventivo</b>
                </td>
                <td className="n">
                  <b>{euro(t.totale)}</b>
                </td>
              </tr>
              {vende && (
                <tr>
                  <td className="mut">Margine stimato</td>
                  <td className={`n ${t.margine < 15 ? "ko-i" : "ok-i"}`}>{t.margine.toFixed(1)}%</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
