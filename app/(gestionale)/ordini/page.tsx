import { and, desc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import type { Metadata } from "next";
import { type CampoFiltro, Filtri } from "@/components/filtri";
import { Link } from "@/components/link";
import { Avatar, Paginatore, Stato, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { ordini } from "@/db/schema";
import { STATI_ORDINE } from "@/lib/dominio";
import { quanti, sfoglia, testoFiltro } from "@/lib/pagine";
import { richiediPersona } from "@/lib/sessione";
import { clientiDi, contiene, ogniParola } from "@/server/elenchi";

export const metadata: Metadata = { title: "Ordini" };

const ORDINI = ["ordine", "ordini"] as const;
const FILTRI: CampoFiltro[] = [
  { tipo: "cerca", nome: "q", etichetta: "Cerca per codice, configurazione o cliente" },
  { tipo: "scelta", nome: "stato", etichetta: "Stato", voci: [{ valore: "", testo: "Tutti gli stati" }, ...STATI_ORDINE.map((s) => ({ valore: s, testo: s }))] },
  { tipo: "spunta", nome: "archiviati", etichetta: "Solo archiviati" },
];

export default async function Ordini({ searchParams }: { searchParams: Promise<{ q?: string; stato?: string; archiviati?: string; pagina?: string }> }) {
  const io = await richiediPersona("/ordini");
  const tecnico = io.ruolo === "tec";
  const p = await searchParams;
  const q = testoFiltro(p.q);
  const stato = STATI_ORDINE.find((s) => s === p.stato);
  const archiviati = p.archiviati === "1";
  const dove = and(
    archiviati ? isNotNull(ordini.archiviatoIl) : isNull(ordini.archiviatoIl),
    tecnico ? or(eq(ordini.tecnicoId, io.id), isNull(ordini.tecnicoId)) : undefined,
    stato && eq(ordini.stato, stato),
    ogniParola(q, (parola) => or(contiene(parola, ordini.codice, ordini.titolo), inArray(ordini.clienteId, clientiDi(parola)))),
  );
  const elenco = await sfoglia(p.pagina, db().$count(ordini, dove), (limit, offset) =>
    db().query.ordini.findMany({ where: dove, with: { cliente: true, tecnico: true, ddt: true }, orderBy: desc(ordini.id), limit, offset }),
  );
  const valori = { q, stato: stato ?? "", archiviati: archiviati ? "1" : "" };
  return (
    <>
      <Testata sezione="/ordini" titolo="Ordini di Lavorazione" sotto={tecnico ? "Ordini assegnati a te per assemblaggio e test" : "Il magazziniere prepara i componenti e assegna gli ordini ai tecnici"} />
      <Filtri base="/ordini" campi={FILTRI} valori={valori} riassunto={quanti(elenco.totale, ORDINI)} />
      <Tabella colonne={["Ordine", "Cliente", "Setup / Configurazione", "Tecnico", "Stato", "DDT / Corriere"]}>
        {elenco.totale === 0 && (
          <tr>
            <td colSpan={6} className="empty">
              {q || stato || archiviati ? "Nessun ordine trovato. Prova a cambiare i filtri." : "Nessun ordine."}
            </td>
          </tr>
        )}
        {elenco.righe.map((o) => (
          <tr key={o.id} className="click">
            <td>
              <Link href={`/ordini/${o.codice}`}>
                <b>{o.codice}</b>
              </Link>
            </td>
            <td>{o.cliente.nome}</td>
            <td>{o.titolo}</td>
            <td>
              {o.tecnico ? (
                <>
                  <Avatar persona={o.tecnico} /> {o.tecnico.nome}
                </>
              ) : (
                <Tag colore="amb">Da assegnare</Tag>
              )}
            </td>
            <td>
              <Stato valore={o.stato} />
            </td>
            <td className="small">
              {o.ddt ? <Tag colore="blu">{o.ddt.numero}</Tag> : "—"} {o.corriere && <Tag>{o.corriere}</Tag>}
            </td>
          </tr>
        ))}
      </Tabella>
      <Paginatore base="/ordini" parametri={valori} elenco={elenco} nomi={ORDINI} />
    </>
  );
}
