import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { NotaArchivio, TagEliminazione } from "@/components/archivio";
import { FinestraModulo } from "@/components/azioni";
import { StatoCliente } from "@/components/cliente";
import { Campo, Scelta, Schede, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti } from "@/db/schema";
import { datiMancanti, elencoMancanti, giorniDa, statoCliente } from "@/lib/cliente";
import { CANALI_CLIENTE, type StatoCliente as Stato, TIPI_CLIENTE } from "@/lib/dominio";
import { richiediPersona } from "@/lib/sessione";
import { creaCliente } from "@/server/commerciale";
import { eliminazioniAperte } from "@/server/eliminazioni";

export const metadata: Metadata = { title: "Clienti" };

/** #64: schede dell'elenco; «da-completare» è il punto di partenza dell'Amministrazione. */
const SCHEDE: [id: string, testo: string, stato?: Stato][] = [
  ["tutti", "Tutti"],
  ["da-completare", "Da completare", "Da completare"],
  ["attivi", "Attivi", "Attivo"],
  ["disattivati", "Disattivati", "Disattivato"],
  ["archiviati", "Archiviati"],
];

export default async function Clienti({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const io = await richiediPersona("/clienti");
  const { tab } = await searchParams;
  const scheda = SCHEDE.find(([id]) => id === tab) ?? SCHEDE[0];
  const [anagrafiche, eliminazioni] = await Promise.all([
    db().query.clienti.findMany({ with: { archiviatoDa: { columns: { nome: true } } }, orderBy: asc(clienti.nome) }),
    eliminazioniAperte("Cliente"),
  ]);
  // i clienti archiviati compaiono solo nella loro scheda
  const tutti = anagrafiche.filter((c) => !c.archiviatoIl);
  const archiviati = anagrafiche.filter((c) => c.archiviatoIl);
  const conta = (stato: Stato) => tutti.filter((c) => statoCliente(c) === stato).length;
  const inArchivio = scheda[0] === "archiviati";
  const elenco = inArchivio ? archiviati : scheda[2] ? tutti.filter((c) => statoCliente(c) === scheda[2]) : tutti;
  const daCompletare = scheda[0] === "da-completare";

  return (
    <>
      <Testata briciole="Clienti" titolo="Anagrafica Clienti" accanto={<Tag>{tutti.length} clienti</Tag>}>
        {(io.ruolo === "ceo" || io.ruolo === "comm") && (
          <FinestraModulo titolo="Nuovo cliente" bottone="+ Nuovo cliente" classe="btn pri" azione={creaCliente} invia="Salva cliente">
            <p className="small mut" style={{ marginTop: 0 }}>
              Bastano i campi con * per registrare il contatto: i dati fiscali si possono completare dopo. Finché mancano, il cliente resta «Da completare».
            </p>
            <div className="grid g2">
              <Campo etichetta="Tipo">
                <Scelta name="tipo" voci={TIPI_CLIENTE} />
              </Campo>
              <Campo etichetta="Ragione sociale / Nome *">
                <input className="in" name="nome" required placeholder="Es. TechDesign Srl" />
              </Campo>
              <Campo etichetta="Telefono *">
                <input className="in" name="telefono" required placeholder="055 ..." />
              </Campo>
              <Campo etichetta="Email *">
                <input className="in" type="email" name="email" required placeholder="info@..." />
              </Campo>
              <Campo etichetta="Canale di provenienza *">
                <select className="in" name="canale" required defaultValue="">
                  <option value="" disabled>
                    Scegli…
                  </option>
                  {CANALI_CLIENTE.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Campo>
              <Campo etichetta="Indirizzo consegna">
                <input className="in" name="indirizzo" />
              </Campo>
              <Campo etichetta="Partita IVA (aziende)">
                <input className="in" name="piva" inputMode="numeric" placeholder="11 cifre" />
              </Campo>
              <Campo etichetta="Codice SDI / PEC (aziende)">
                <input className="in" name="sdi" />
              </Campo>
              <Campo etichetta="Codice fiscale (privati)">
                <input className="in" name="codiceFiscale" style={{ textTransform: "uppercase" }} placeholder="16 caratteri (persona) o 11 cifre" />
              </Campo>
            </div>
          </FinestraModulo>
        )}
      </Testata>
      <Schede
        base="/clienti"
        attiva={scheda[0]}
        voci={SCHEDE.map(([id, testo, stato]) => [id, stato ? `${testo} (${conta(stato)})` : id === "archiviati" ? `${testo} (${archiviati.length})` : testo] as [string, string])}
      />
      {daCompletare && (
        <p className="small mut" style={{ marginTop: 0 }}>
          Clienti registrati senza tutti i dati obbligatori. Apri la scheda, completa i dati mancanti e il cliente diventa «Attivo».
        </p>
      )}
      <Tabella colonne={inArchivio ? ["Cliente", "Stato", "Motivo dell'archiviazione"] : daCompletare ? ["Cliente", "Stato", "Dati mancanti", "Da", "Canale"] : ["Cliente", "Stato", "Tipo", "Telefono", "Email", "P.IVA / CF / SDI"]}>
        {elenco.length === 0 && (
          <tr>
            <td colSpan={6} className="mut">
              {daCompletare ? "Nessun cliente da completare." : inArchivio ? "Nessun cliente in archivio." : "Nessun cliente."}
            </td>
          </tr>
        )}
        {elenco.map((c) => (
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
              <StatoCliente cliente={c} /> <TagEliminazione eliminazione={eliminazioni.get(String(c.id))} />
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
    </>
  );
}
