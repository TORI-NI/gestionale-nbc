import { asc, desc, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { NuovoPreventivo } from "@/components/nuovo-preventivo";
import { EtichetteScadenza } from "@/components/scadenza";
import { Stato, Tabella, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti, preventivi } from "@/db/schema";
import { totali } from "@/lib/dominio";
import { euro, giorno } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";

export const metadata: Metadata = { title: "Preventivi" };

export default async function Preventivi() {
  const io = await richiediPersona("/preventivi");
  // l'Amministrazione vede i clienti (#64) ma non crea preventivi
  const vende = io.ruolo === "ceo" || io.ruolo === "comm";
  const [elenco, anagrafiche] = await Promise.all([
    db().query.preventivi.findMany({ with: { cliente: true, righe: true }, orderBy: desc(preventivi.id) }),
    // #64: i clienti disattivati non ricevono nuovi preventivi
    vende ? db().select({ id: clienti.id, nome: clienti.nome }).from(clienti).where(isNull(clienti.disattivatoIl)).orderBy(asc(clienti.nome)) : [],
  ]);
  return (
    <>
      <Testata briciole="Preventivi" titolo="Preventivi (Setup & Periferiche)">
        {vende && <NuovoPreventivo clienti={anagrafiche} />}
      </Testata>
      <Tabella colonne={["Preventivo", "Cliente", "Oggetto", "Stato", "Scadenza", { testo: "Totale (IVA incl.)", n: true }]}>
        {elenco.map((p) => (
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
              <Stato valore={p.stato} />
            </td>
            <td className="small">
              {p.scadenza && p.stato !== "Accettato" ? (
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
    </>
  );
}
