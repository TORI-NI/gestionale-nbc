import { and, asc, desc, inArray, isNotNull, isNull, or } from "drizzle-orm";
import type { Metadata } from "next";
import { NotaArchivio, TagEliminazione } from "@/components/archivio";
import { Pulsante } from "@/components/azioni";
import { type CampoFiltro, Filtri } from "@/components/filtri";
import { Link } from "@/components/link";
import { NuovoPreventivo } from "@/components/nuovo-preventivo";
import { EtichetteScadenza } from "@/components/scadenza";
import { Esporta, Paginatore, Schede, Stato, Tabella, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti, modelliPreventivo, preventivi } from "@/db/schema";
import { nomeStatoPreventivo, totali } from "@/lib/dominio";
import { euro, giorno } from "@/lib/formato";
import { quanti, sfoglia, testoFiltro } from "@/lib/pagine";
import { richiediPersona } from "@/lib/sessione";
import { eliminaModello } from "@/server/commerciale";
import { clientiDi, contiene, ogniParola } from "@/server/elenchi";
import { eliminazioniAperte } from "@/server/eliminazioni";
import { trattativeAperte } from "@/server/trattative-aperte";

export const metadata: Metadata = { title: "Preventivi" };

const PREVENTIVI = ["preventivo", "preventivi"] as const;
const FILTRI: CampoFiltro[] = [{ tipo: "cerca", nome: "q", etichetta: "Cerca per codice, oggetto o cliente" }];

export default async function Preventivi({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; pagina?: string }> }) {
  const io = await richiediPersona("/preventivi");
  // l'Amministrazione vede i clienti (#64) ma non crea preventivi
  const vende = io.ruolo === "ceo" || io.ruolo === "comm";
  const p = await searchParams;
  const inArchivio = p.tab === "archiviati";
  const q = testoFiltro(p.q);
  const dove = and(
    inArchivio ? isNotNull(preventivi.archiviatoIl) : isNull(preventivi.archiviatoIl),
    ogniParola(q, (parola) => or(contiene(parola, preventivi.codice, preventivi.titolo), inArray(preventivi.clienteId, clientiDi(parola)))),
  );
  const [elenco, archiviati, anagrafiche, modelli, eliminazioni, aperte] = await Promise.all([
    sfoglia(p.pagina, db().$count(preventivi, dove), (limit, offset) =>
      db().query.preventivi.findMany({ where: dove, with: { cliente: true, righe: true, archiviatoDa: { columns: { nome: true } } }, orderBy: desc(preventivi.id), limit, offset }),
    ),
    db().$count(preventivi, isNotNull(preventivi.archiviatoIl)),
    // i clienti archiviati non ricevono nuovi preventivi
    vende ? db().select({ id: clienti.id, nome: clienti.nome }).from(clienti).where(isNull(clienti.archiviatoIl)).orderBy(asc(clienti.nome)) : [],
    vende ? db().query.modelliPreventivo.findMany({ with: { righe: true, autore: true }, orderBy: asc(modelliPreventivo.nome) }) : [],
    eliminazioniAperte("Preventivo"),
    vende ? trattativeAperte(io) : [],
  ]);
  const scheda = inArchivio ? "archiviati" : "elenco";
  return (
    <>
      <Testata sezione="/preventivi" titolo="Preventivi (Setup & Periferiche)">
        {vende && <Esporta tipo="preventivi" testo="Esporta tutti i preventivi" />}
        {vende && <NuovoPreventivo clienti={anagrafiche} modelli={modelli} trattative={aperte} />}
      </Testata>
      <Schede
        base="/preventivi"
        attiva={scheda}
        voci={[
          ["elenco", "Preventivi"],
          ["archiviati", `Archiviati (${archiviati})`],
        ]}
      />
      <Filtri base="/preventivi" fissi={{ tab: scheda }} campi={FILTRI} valori={{ q }} riassunto={quanti(elenco.totale, PREVENTIVI)} />
      <Tabella colonne={["Preventivo", "Cliente", "Oggetto", "Stato", inArchivio ? "Motivo dell'archiviazione" : "Scadenza", { testo: "Totale (IVA incl.)", n: true }]}>
        {elenco.totale === 0 && (
          <tr>
            <td colSpan={6} className="empty">
              {q ? "Nessun preventivo trovato. Prova a cambiare la ricerca." : inArchivio ? "Nessun preventivo in archivio." : "Nessun preventivo."}
            </td>
          </tr>
        )}
        {elenco.righe.map((p) => (
          <tr key={p.id} className="click">
            <td>
              <Link href={`/preventivi/${p.codice}`}>
                <b>{p.codice}</b>
              </Link>{" "}
              <span className="small mut">v{p.versione}</span>
            </td>
            <td>{p.cliente.nome}</td>
            <td>{p.titolo}</td>
            <td>
              <Stato valore={p.stato} testo={nomeStatoPreventivo(p.stato)} /> <TagEliminazione eliminazione={eliminazioni.get(String(p.id))} />
            </td>
            <td className="small">
              {inArchivio ? (
                <NotaArchivio motivo={p.motivoArchivio} il={p.archiviatoIl} da={p.archiviatoDa?.nome} />
              ) : p.scadenza && p.stato !== "Accettato" ? (
                <>
                  {giorno(p.scadenza)} <EtichetteScadenza p={p} conTipo={false} />
                </>
              ) : (
                <span className="mut">—</span>
              )}
            </td>
            <td className="n">
              <b>{euro(totali(p.righe).totale)}</b>
            </td>
          </tr>
        ))}
      </Tabella>
      <Paginatore base="/preventivi" parametri={{ tab: scheda, q }} elenco={elenco} nomi={PREVENTIVI} />
      {vende && !inArchivio && modelli.length > 0 && (
        <>
          <h3 style={{ margin: "22px 0 8px" }}>Modelli salvati</h3>
          <Tabella colonne={["Modello", "Descrizione", { testo: "Voci", n: true }, "Creato da", ""]}>
            {modelli.map((m) => (
              <tr key={m.id}>
                <td>
                  <b>{m.nome}</b>
                </td>
                <td className="small">{m.descrizione || <span className="mut">—</span>}</td>
                <td className="n">{m.righe.length}</td>
                <td className="small">{m.autore.nome}</td>
                <td className="n">
                  {(m.creatoDa === io.id || io.ruolo === "ceo") && (
                    <Pulsante azione={eliminaModello} dati={{ id: m.id }} classe="btn dang">
                      Elimina
                    </Pulsante>
                  )}
                </td>
              </tr>
            ))}
          </Tabella>
        </>
      )}
    </>
  );
}
