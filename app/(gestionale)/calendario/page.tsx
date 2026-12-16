import { and, between, desc, eq, gte, isNotNull, isNull, lte, ne } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { AzioniArchivio, NotaArchivio, TagEliminazione } from "@/components/archivio";
import { FinestraModulo } from "@/components/azioni";
import { CampiEvento, EventoCalendario } from "@/components/evento";
import { EtichetteScadenza } from "@/components/scadenza";
import { Esporta, Schede, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { eventi, permessi, preventivi } from "@/db/schema";
import { aggiungiGiorni, giorno, giornoSettimana, lunedi, oggi, periodo } from "@/lib/formato";
import { decideEliminazioni, puoArchiviare } from "@/lib/permessi-archivio";
import { richiediPersona } from "@/lib/sessione";
import { creaEvento } from "@/server/aziendale";
import { eliminazioniAperte } from "@/server/eliminazioni";

export const metadata: Metadata = { title: "Calendario condiviso" };

export default async function Calendario({ searchParams }: { searchParams: Promise<{ dal?: string; tab?: string }> }) {
  const io = await richiediPersona("/calendario");
  const { dal, tab } = await searchParams;
  const inArchivio = tab === "archiviati";
  const valida = dal && /^\d{4}-\d{2}-\d{2}$/.test(dal) && !Number.isNaN(Date.parse(dal));
  const inizio = lunedi(valida ? dal : oggi());
  const giorni = Array.from({ length: 7 }, (_, i) => aggiungiGiorni(inizio, i));
  const fine = giorni[6];

  const [impegni, assenze, scadenze, archiviati, eliminazioni] = await Promise.all([
    db().query.eventi.findMany({ where: and(between(eventi.data, inizio, fine), isNull(eventi.archiviatoIl)), with: { persona: true, cliente: true }, orderBy: [eventi.data, eventi.ora] }),
    db().query.permessi.findMany({ where: and(eq(permessi.stato, "Approvato"), lte(permessi.dal, fine), gte(permessi.al, inizio)), with: { persona: true } }),
    // #37: scadenze dei preventivi ancora aperti
    db().query.preventivi.findMany({ where: and(between(preventivi.scadenza, inizio, fine), ne(preventivi.stato, "Accettato"), isNull(preventivi.archiviatoIl)), with: { cliente: true, responsabile: true }, orderBy: preventivi.codice }),
    db().query.eventi.findMany({ where: isNotNull(eventi.archiviatoIl), with: { persona: true, archiviatoDa: { columns: { nome: true } } }, orderBy: [desc(eventi.data), desc(eventi.ora)] }),
    eliminazioniAperte("Evento"),
  ]);
  const decide = decideEliminazioni(io.ruolo);
  const gestisce = (e: { staffId: number }) => puoArchiviare("Evento", io.ruolo, io.id, e.staffId);

  return (
    <>
      <Testata briciole="Calendario condiviso" titolo="Calendario condiviso" sotto="Appuntamenti, installazioni, scadenze dei preventivi e ferie/permessi approvati dall'Amministrazione">
        <Esporta tipo="calendario" formato="ics" testo="Esporta .ics" />
        <Esporta tipo="calendario" formato="csv" testo="Esporta CSV" />
        <FinestraModulo titolo="Nuovo evento" bottone="+ Nuovo evento" classe="btn pri" azione={creaEvento} invia="Salva">
          <CampiEvento valori={{ data: oggi(), ora: "14:30" }} />
        </FinestraModulo>
      </Testata>
      <Schede
        base="/calendario"
        attiva={inArchivio ? "archiviati" : "settimana"}
        voci={[
          ["settimana", "Settimana"],
          ["archiviati", `Archiviati (${archiviati.length})`],
        ]}
      />
      {inArchivio ? (
        <Tabella colonne={["Quando", "Evento", "Di", "Motivo dell'archiviazione", ""]}>
          {archiviati.length === 0 && (
            <tr>
              <td colSpan={5} className="empty">
                Nessun evento in archivio.
              </td>
            </tr>
          )}
          {archiviati.map((e) => (
            <tr key={e.id}>
              <td className="small">
                {giorno(e.data)} {e.ora.slice(0, 5)}
              </td>
              <td>
                <b>{e.titolo}</b> <Tag>{e.tipo}</Tag> <TagEliminazione eliminazione={eliminazioni.get(String(e.id))} />
              </td>
              <td className="small">{e.persona.nome}</td>
              <td>
                <NotaArchivio motivo={e.motivoArchivio} il={e.archiviatoIl} da={e.archiviatoDa?.nome} />
              </td>
              <td className="n">
                {gestisce(e) && <AzioniArchivio tipo="Evento" id={e.id} nome={`l'evento «${e.titolo}»`} decide={decide} eliminazione={eliminazioni.get(String(e.id))} />}
              </td>
            </tr>
          ))}
        </Tabella>
      ) : (
        <>
          <div className="row" style={{ marginBottom: 14 }}>
            <Link className="btn sm" href={`/calendario?dal=${aggiungiGiorni(inizio, -7)}`} aria-label="Settimana precedente">
              ←
            </Link>
            <Link className="btn sm" href="/calendario">
              Questa settimana
            </Link>
            <Link className="btn sm" href={`/calendario?dal=${aggiungiGiorni(inizio, 7)}`} aria-label="Settimana successiva">
              →
            </Link>
            <b>{periodo(inizio, fine)}</b>
          </div>
          <div className="grid" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(200px,1fr))" }}>
            {giorni.map((g) => {
              const qui = impegni.filter((e) => e.data === g);
              const assenti = assenze.filter((p) => g >= p.dal && g <= p.al);
              const inScadenza = scadenze.filter((p) => p.scadenza === g);
              return (
                <div key={g} className={`card giorno ${g === oggi() ? "oggi" : ""}`}>
                  <div className="row" style={{ marginBottom: 8 }}>
                    <b>
                      {giornoSettimana(g)} {giorno(g)}
                    </b>
                    {g === oggi() && <Tag colore="blu">Oggi</Tag>}
                  </div>
                  {assenti.map((a) => (
                    <div key={a.id} className="alert a-amb" style={{ padding: "5px 8px", marginBottom: 6, fontSize: 11.5 }}>
                      <span>
                        Assente: <b>{a.persona.nome}</b> ({a.tipo})
                      </span>
                    </div>
                  ))}
                  {inScadenza.map((p) => (
                    <Link key={`pv-${p.id}`} href={`/preventivi/${p.codice}`} className="evento" style={{ display: "block" }} aria-label={`Scadenza preventivo ${p.codice}`}>
                      <div className="small">
                        <b>Scade</b> {p.codice} · {p.titolo}
                      </div>
                      <div className="small mut">
                        {p.responsabile.nome} · {p.cliente.nome}
                      </div>
                      <EtichetteScadenza p={p} />
                      {p.notaScadenza && <div className="small mut">{p.notaScadenza}</div>}
                    </Link>
                  ))}
                  {qui.map((e) => (
                    <EventoCalendario key={e.id} e={e} proprio={e.staffId === io.id} gestisce={gestisce(e)} decide={decide} inAttesa={eliminazioni.has(String(e.id))} />
                  ))}
                  {qui.length === 0 && assenti.length === 0 && inScadenza.length === 0 && <div className="small mut">Nessun impegno</div>}
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}
