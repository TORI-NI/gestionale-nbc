import { asc, desc, isNull } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { Pulsante } from "@/components/azioni";
import { NuovoPreventivo } from "@/components/nuovo-preventivo";
import { EtichetteScadenza } from "@/components/scadenza";
import { Esporta, Stato, Tabella, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti, modelliPreventivo, preventivi } from "@/db/schema";
import { totali } from "@/lib/dominio";
import { euro, giorno } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { eliminaModello } from "@/server/commerciale";

export const metadata: Metadata = { title: "Preventivi" };

export default async function Preventivi() {
  const io = await richiediPersona("/preventivi");
  // l'Amministrazione vede i clienti (#64) ma non crea preventivi
  const vende = io.ruolo === "ceo" || io.ruolo === "comm";
  const [elenco, anagrafiche, modelli] = await Promise.all([
    db().query.preventivi.findMany({ with: { cliente: true, righe: true }, orderBy: desc(preventivi.id) }),
    // #64: i clienti disattivati non ricevono nuovi preventivi
    vende ? db().select({ id: clienti.id, nome: clienti.nome }).from(clienti).where(isNull(clienti.disattivatoIl)).orderBy(asc(clienti.nome)) : [],
    vende ? db().query.modelliPreventivo.findMany({ with: { righe: true, autore: true }, orderBy: asc(modelliPreventivo.nome) }) : [],
  ]);
  return (
    <>
      <Testata briciole="Preventivi" titolo="Preventivi (Setup & Periferiche)">
        {vende && <Esporta tipo="preventivi" testo="Esporta tutti i preventivi" />}
        {vende && <NuovoPreventivo clienti={anagrafiche} modelli={modelli} />}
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
      {vende && modelli.length > 0 && (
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
