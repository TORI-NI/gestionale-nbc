import { and, between, eq, gte, lte, ne } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { FinestraModulo } from "@/components/azioni";
import { EtichetteScadenza } from "@/components/scadenza";
import { Campo, Esporta, Scelta, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { eventi, permessi, preventivi } from "@/db/schema";
import { TIPI_EVENTO } from "@/lib/dominio";
import { aggiungiGiorni, giorno, giornoSettimana, lunedi, oggi, periodo } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { creaEvento, modificaEvento } from "@/server/aziendale";

export const metadata: Metadata = { title: "Calendario condiviso" };

export default async function Calendario({ searchParams }: { searchParams: Promise<{ dal?: string }> }) {
  const io = await richiediPersona("/calendario");
  const { dal } = await searchParams;
  const valida = dal && /^\d{4}-\d{2}-\d{2}$/.test(dal) && !Number.isNaN(Date.parse(dal));
  const inizio = lunedi(valida ? dal : oggi());
  const giorni = Array.from({ length: 7 }, (_, i) => aggiungiGiorni(inizio, i));
  const fine = giorni[6];

  const [impegni, assenze, scadenze] = await Promise.all([
    db().query.eventi.findMany({ where: between(eventi.data, inizio, fine), with: { persona: true, cliente: true }, orderBy: [eventi.data, eventi.ora] }),
    db().query.permessi.findMany({ where: and(eq(permessi.stato, "Approvato"), lte(permessi.dal, fine), gte(permessi.al, inizio)), with: { persona: true } }),
    // #37: scadenze dei preventivi ancora aperti
    db().query.preventivi.findMany({ where: and(between(preventivi.scadenza, inizio, fine), ne(preventivi.stato, "Accettato")), with: { cliente: true, responsabile: true }, orderBy: preventivi.codice }),
  ]);

  return (
    <>
      <Testata briciole="Calendario condiviso" titolo="Calendario condiviso" sotto="Appuntamenti, installazioni, scadenze dei preventivi e ferie/permessi approvati dall'Amministrazione">
        <Esporta tipo="calendario" formato="ics" testo="Esporta .ics" />
        <Esporta tipo="calendario" formato="csv" testo="Esporta CSV" />
        <FinestraModulo titolo="Nuovo evento" bottone="+ Nuovo evento" classe="btn pri" azione={creaEvento} invia="Salva">
          <div className="grid g2">
            <Campo etichetta="Titolo *">
              <input className="in" name="titolo" required placeholder="Es. Consegna setup" />
            </Campo>
            <Campo etichetta="Tipo">
              <Scelta name="tipo" voci={TIPI_EVENTO} />
            </Campo>
            <Campo etichetta="Data">
              <input className="in" type="date" name="data" required defaultValue={oggi()} />
            </Campo>
            <Campo etichetta="Ora">
              <input className="in" type="time" name="ora" required defaultValue="14:30" />
            </Campo>
          </div>
        </FinestraModulo>
      </Testata>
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
                <div key={e.id} className="evento">
                  <div className="small">
                    <b>{e.ora.slice(0, 5)}</b> {e.titolo}
                  </div>
                  <div className="small mut">
                    {e.persona.nome}
                    {e.cliente && ` · ${e.cliente.nome}`}
                  </div>
                  {e.staffId === io.id && (
                    <FinestraModulo titolo="Modifica evento" bottone="Modifica" classe="btn sm" nomeAccessibile={`Modifica evento: ${e.titolo}`} azione={modificaEvento} dati={{ id: e.id }} invia="Salva modifiche">
                      <div className="grid g2">
                        <Campo etichetta="Titolo *">
                          <input className="in" name="titolo" required defaultValue={e.titolo} />
                        </Campo>
                        <Campo etichetta="Tipo">
                          <Scelta name="tipo" voci={TIPI_EVENTO} defaultValue={e.tipo} />
                        </Campo>
                        <Campo etichetta="Data">
                          <input className="in" type="date" name="data" required defaultValue={e.data} />
                        </Campo>
                        <Campo etichetta="Ora">
                          <input className="in" type="time" name="ora" required defaultValue={e.ora.slice(0, 5)} />
                        </Campo>
                      </div>
                    </FinestraModulo>
                  )}
                </div>
              ))}
              {qui.length === 0 && assenti.length === 0 && inScadenza.length === 0 && <div className="small mut">Nessun impegno</div>}
            </div>
          );
        })}
      </div>
    </>
  );
}
