import type { Metadata } from "next";
import { NotaArchivio, TagEliminazione } from "@/components/archivio";
import { StatoCommerciale } from "@/components/cliente";
import { type CampoFiltro, Filtri } from "@/components/filtri";
import { Link } from "@/components/link";
import { NuovoCliente } from "@/components/nuovo-cliente";
import { Esporta, Paginatore, Schede, Tabella, Tag, Testata } from "@/components/ui";
import { datiMancanti, elencoMancanti, giorniDa } from "@/lib/cliente";
import type { StatoCliente as Stato } from "@/lib/dominio";
import { quanti, testoFiltro } from "@/lib/pagine";
import { richiediPersona } from "@/lib/sessione";
import { contaClienti, elencoClienti } from "@/server/elenchi";
import { eliminazioniAperte } from "@/server/eliminazioni";
import { valutazioniClienti } from "@/server/esportazioni";

export const metadata: Metadata = { title: "Clienti" };

/** #64: schede dell'elenco; «da-completare» è il punto di partenza dell'Amministrazione. */
const SCHEDE: [id: string, testo: string, stato?: Stato][] = [
  ["tutti", "Tutti"],
  ["da-completare", "Da completare", "Da completare"],
  ["attivi", "Attivi", "Attivo"],
  ["archiviati", "Archiviati"],
];

const CLIENTI = ["cliente", "clienti"] as const;
const FILTRI: CampoFiltro[] = [{ tipo: "cerca", nome: "q", etichetta: "Cerca per nome, contatto, indirizzo o dati fiscali" }];

export default async function Clienti({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; pagina?: string }> }) {
  const io = await richiediPersona("/clienti");
  const { tab, pagina, ...p } = await searchParams;
  const q = testoFiltro(p.q);
  // #95: l'archivio dei clienti lo vede solo il CEO
  const schede = io.ruolo === "ceo" ? SCHEDE : SCHEDE.filter(([id]) => id !== "archiviati");
  const scheda = schede.find(([id]) => id === tab) ?? schede[0];
  // i clienti archiviati compaiono solo nella loro scheda
  const inArchivio = scheda[0] === "archiviati";
  const [elenco, conta, eliminazioni, valutazioni] = await Promise.all([elencoClienti({ q, stato: scheda[2], archiviati: inArchivio }, pagina), contaClienti(), eliminazioniAperte("Cliente"), valutazioniClienti()]);
  const daCompletare = scheda[0] === "da-completare";

  return (
    <>
      <Testata sezione="/clienti" titolo="Anagrafica Clienti" accanto={<Tag>{quanti(conta.tutti, CLIENTI)}</Tag>}>
        <Esporta tipo="clienti" testo="Esporta tutti i clienti" />
        {(io.ruolo === "ceo" || io.ruolo === "comm") && <NuovoCliente />}
      </Testata>
      <Schede
        base="/clienti"
        attiva={scheda[0]}
        voci={schede.map(([id, testo, stato]) => [id, stato ? `${testo} (${conta[stato]})` : id === "archiviati" ? `${testo} (${conta.archiviati})` : testo] as [string, string])}
      />
      {daCompletare && (
        <p className="small mut" style={{ marginTop: 0 }}>
          Clienti registrati senza tutti i dati obbligatori. Apri la scheda, completa i dati mancanti e il cliente diventa «Attivo».
        </p>
      )}
      <Filtri base="/clienti" fissi={{ tab: scheda[0] }} campi={FILTRI} valori={{ q }} riassunto={quanti(elenco.totale, CLIENTI)} />
      <Tabella colonne={inArchivio ? ["Cliente", "Stato", "Motivo dell'archiviazione"] : daCompletare ? ["Cliente", "Stato", "Dati mancanti", "Da", "Canale"] : ["Cliente", "Stato", "Tipo", "Telefono", "Email", "P.IVA / CF / SDI"]}>
        {elenco.totale === 0 && (
          <tr>
            <td colSpan={6} className="mut">
              {q ? "Nessun cliente trovato. Prova a cambiare la ricerca." : daCompletare ? "Nessun cliente da completare." : inArchivio ? "Nessun cliente in archivio." : "Nessun cliente."}
            </td>
          </tr>
        )}
        {elenco.righe.map((c) => (
          <tr key={c.id} className="click">
            <td>
              <Link href={`/clienti/${c.codice}`}>
                <b>{c.nome}</b>
              </Link>
              <div className="small mut">
                {c.codice} · {c.indirizzo || "—"}
              </div>
            </td>
            <td>
              <StatoCommerciale cliente={c} valutazione={valutazioni.get(c.codice)} /> <TagEliminazione eliminazione={eliminazioni.get(String(c.id))} />
            </td>
            {inArchivio ? (
              <td>
                <NotaArchivio motivo={c.motivoArchivio} il={c.archiviatoIl} da={c.archiviatoDa?.nome} />
              </td>
            ) : daCompletare ? (
              <>
                <td className="small">{elencoMancanti(datiMancanti(c))}</td>
                <td className="small">{giorniDa(c.creatoIl) === 1 ? "1 giorno" : `${giorniDa(c.creatoIl)} giorni`}</td>
                <td className="small">{c.canale}</td>
              </>
            ) : (
              <>
                <td>
                  <Tag colore={c.tipo === "Azienda" ? "vio" : "blu"}>{c.tipo}</Tag>
                </td>
                <td>{c.telefono || "—"}</td>
                <td>{c.email}</td>
                <td className="small">
                  {c.piva || "—"} · {c.codiceFiscale || "—"} · {c.sdi || "—"}
                </td>
              </>
            )}
          </tr>
        ))}
      </Tabella>
      <Paginatore base="/clienti" parametri={{ tab: scheda[0], q }} elenco={elenco} nomi={CLIENTI} />
    </>
  );
}
