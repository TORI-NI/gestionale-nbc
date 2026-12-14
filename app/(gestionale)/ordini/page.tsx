import { desc, eq, isNull, or } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, Stato, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { ordini } from "@/db/schema";
import { richiediPersona } from "@/lib/sessione";

export const metadata: Metadata = { title: "Ordini" };

export default async function Ordini() {
  const io = await richiediPersona("/ordini");
  const tecnico = io.ruolo === "tec";
  const elenco = await db().query.ordini.findMany({
    where: tecnico ? or(eq(ordini.tecnicoId, io.id), isNull(ordini.tecnicoId)) : undefined,
    with: { cliente: true, tecnico: true, ddt: true },
    orderBy: desc(ordini.id),
  });
  return (
    <>
      <Testata briciole="Ordini & Assemblaggio" titolo="Ordini di Lavorazione" sotto={tecnico ? "Ordini assegnati a te per assemblaggio e test" : "Il magazziniere prepara i componenti e assegna gli ordini ai tecnici"} />
      <Tabella colonne={["Ordine", "Cliente", "Setup / Configurazione", "Tecnico", "Stato", "DDT / Corriere"]}>
        {elenco.length === 0 && (
          <tr>
            <td colSpan={6} className="empty">
              Nessun ordine.
            </td>
          </tr>
        )}
        {elenco.map((o) => (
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
    </>
  );
}
