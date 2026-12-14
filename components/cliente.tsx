import Link from "next/link";
import type { clienti } from "@/db/schema";
import { datiMancanti, elencoMancanti } from "@/lib/cliente";

/** Avviso «anagrafica incompleta» (#39, #40); non mostra nulla se il cliente è completo. */
export function AnagraficaIncompleta({ cliente, perPreventivo = false }: { cliente: typeof clienti.$inferSelect; perPreventivo?: boolean }) {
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
