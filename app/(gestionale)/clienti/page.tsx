import { asc } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { FinestraModulo } from "@/components/azioni";
import { Campo, Scelta, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti } from "@/db/schema";
import { TIPI_CLIENTE } from "@/lib/dominio";
import { richiediPersona } from "@/lib/sessione";
import { creaCliente } from "@/server/commerciale";

export const metadata: Metadata = { title: "Clienti" };

export default async function Clienti() {
  await richiediPersona("/clienti");
  const elenco = await db().select().from(clienti).orderBy(asc(clienti.nome));
  return (
    <>
      <Testata briciole="Clienti" titolo="Anagrafica Clienti" accanto={<Tag>{elenco.length} clienti</Tag>}>
        <FinestraModulo titolo="Nuovo cliente" bottone="+ Nuovo cliente" classe="btn pri" azione={creaCliente} invia="Salva cliente">
          <div className="grid g2">
            <Campo etichetta="Tipo">
              <Scelta name="tipo" voci={TIPI_CLIENTE} />
            </Campo>
            <Campo etichetta="Ragione sociale / Nome *">
              <input className="in" name="nome" required placeholder="Es. TechDesign Srl" />
            </Campo>
            <Campo etichetta="Email *">
              <input className="in" type="email" name="email" required placeholder="info@..." />
            </Campo>
            <Campo etichetta="Telefono *">
              <input className="in" name="telefono" placeholder="055 ..." />
            </Campo>
            <Campo etichetta="Partita IVA (aziende) *">
              <input className="in" name="piva" inputMode="numeric" placeholder="11 cifre" />
            </Campo>
            <Campo etichetta="Codice fiscale (privati) *">
              <input className="in" name="codiceFiscale" style={{ textTransform: "uppercase" }} placeholder="16 caratteri (persona) o 11 cifre" />
            </Campo>
            <Campo etichetta="Codice SDI / PEC (aziende) *">
              <input className="in" name="sdi" />
            </Campo>
            <Campo etichetta="Indirizzo consegna *">
              <input className="in" name="indirizzo" />
            </Campo>
          </div>
        </FinestraModulo>
      </Testata>
      <Tabella colonne={["Cliente", "Tipo", "Telefono", "Email", "P.IVA / CF / SDI"]}>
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
              <Tag colore={c.tipo === "Azienda" ? "vio" : "blu"}>{c.tipo}</Tag>
            </td>
            <td>{c.telefono || "—"}</td>
            <td>{c.email}</td>
            <td className="small">
              {c.piva || "—"} · {c.codiceFiscale || "—"} · {c.sdi || "—"}
            </td>
          </tr>
        ))}
      </Tabella>
    </>
  );
}
