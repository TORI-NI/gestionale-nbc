import Link from "next/link";
import type { clienti } from "@/db/schema";
import { completezza, datiMancanti, elencoMancanti, statoCliente } from "@/lib/cliente";
import { Stato } from "./ui";

type Cliente = typeof clienti.$inferSelect;

/** Avviso «anagrafica incompleta» (#39, #40); non mostra nulla se il cliente è completo. */
export function AnagraficaIncompleta({ cliente, perPreventivo = false }: { cliente: Cliente; perPreventivo?: boolean }) {
  const mancanti = datiMancanti(cliente);
  if (!mancanti.length) return null;
  return (
    <div className="alert a-amb" role="status">
      <b>Anagrafica incompleta:</b> {elencoMancanti(mancanti)}.
      {perPreventivo ? (
        <>
          {" "}
          Il preventivo si può preparare, ma per confermarlo e inviarlo{" "}
          <Link href={`/clienti/${cliente.codice}`}>completa la scheda di {cliente.nome}</Link>.
        </>
      ) : (
        " Completala qui sotto: senza questi dati non si possono emettere preventivi."
      )}
    </div>
  );
}

/** Etichetta colorata con lo stato del cliente (#64). */
export const StatoCliente = ({ cliente }: { cliente: Cliente }) => <Stato valore={statoCliente(cliente)} />;

/** #64: barra con i soli dati obbligatori che mancano; sparisce quando il cliente è completo. */
export function BarraCompletezza({ cliente }: { cliente: Cliente }) {
  const mancanti = datiMancanti(cliente);
  if (!mancanti.length || cliente.disattivatoIl) return null;
  const percentuale = completezza(cliente);
  return (
    <div className="alert a-amb" role="status" style={{ display: "block" }}>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: 6 }}>
        <span>
          <b>Cliente da completare:</b> {elencoMancanti(mancanti)}.
        </span>
        <b>{percentuale}%</b>
      </div>
      <div className="bar" role="progressbar" aria-label="Dati obbligatori presenti" aria-valuenow={percentuale} aria-valuemin={0} aria-valuemax={100}>
        <b style={{ width: `${percentuale}%` }} />
      </div>
      <div className="small" style={{ marginTop: 6 }}>
        Finché mancano questi dati non si possono confermare né inviare preventivi. Completali qui sotto: il cliente diventerà «Attivo».
      </div>
    </div>
  );
}
