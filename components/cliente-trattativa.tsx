"use client";
import { useState } from "react";
import { Campo, Scelta } from "./ui";

/** Trattativa aperta a cui collegare il preventivo; il server controlla che sia dello stesso cliente. */
export type TrattativaAperta = { id: number; titolo: string; clienteId: number };

/** Cliente del nuovo preventivo e, tra le sue trattative aperte, quella a cui collegarlo. */
export function ClienteETrattativa({ clienti, trattative }: { clienti: { id: number; nome: string }[]; trattative: TrattativaAperta[] }) {
  const [clienteId, setClienteId] = useState(clienti[0]?.id);
  const sue = trattative.filter((t) => t.clienteId === clienteId);
  return (
    <>
      <Campo etichetta="Cliente *" largo>
        <Scelta name="clienteId" required onChange={(e) => setClienteId(Number(e.target.value))} voci={clienti.map((c) => ({ valore: c.id, testo: c.nome }))} />
      </Campo>
      {trattative.length > 0 && (
        <Campo etichetta="Trattativa collegata" aiuto="All'invio passa a «Preventivo inviato», all'accettazione a «Vinta»" largo>
          {/* con un altro cliente la scelta riparte: un preventivo segue solo una trattativa dello stesso cliente */}
          <Scelta key={clienteId} name="trattativaId" defaultValue="" voci={[{ valore: "", testo: sue.length ? "Nessuna trattativa" : "Nessuna trattativa aperta con questo cliente" }, ...sue.map((t) => ({ valore: t.id, testo: t.titolo }))]} />
        </Campo>
      )}
    </>
  );
}
