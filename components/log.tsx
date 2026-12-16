"use client";
import { useState } from "react";
import { Archivia, Elimina, Ripristina } from "./archivio";
import { Tabella, Tag } from "./ui";

export type RigaLog = { id: number; quando: string; nome: string; ruolo: string; azione: string; eliminazione?: string; archiviazione?: string };

/**
 * Attività del log con la scelta delle righe da archiviare, ripristinare o eliminare insieme.
 * A gruppi e non una alla volta: anche queste operazioni finiscono nel log, una riga ciascuna.
 */
export function TabellaLog({ righe, archiviate, decide }: { righe: RigaLog[]; archiviate: boolean; decide: boolean }) {
  const [scelte, setScelte] = useState<ReadonlySet<number>>(new Set());
  const disponibili = righe.filter((r) => !r.eliminazione);
  // contano solo le righe ancora in pagina: dopo un'operazione o un cambio pagina le altre non ci sono più
  const attive = disponibili.filter((r) => scelte.has(r.id));
  const tutte = disponibili.length > 0 && attive.length === disponibili.length;
  const cambia = (id: number) => setScelte((s) => new Set(s.has(id) ? [...s].filter((x) => x !== id) : [...s, id]));
  const comune = { tipo: "Log", id: attive.map((r) => r.id).join(","), nome: attive.length === 1 ? "1 attività" : `${attive.length} attività`, classe: "btn sm" } as const;

  return (
    <>
      <div className="row" style={{ marginBottom: 10, minHeight: 30 }}>
        <label className="small" style={{ display: "inline-flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
          <input type="checkbox" checked={tutte} disabled={!disponibili.length} onChange={() => setScelte(new Set(tutte ? [] : disponibili.map((r) => r.id)))} /> Seleziona tutte in questa pagina
        </label>
        {attive.length > 0 && (
          <>
            <span className="small mut" aria-live="polite">
              {attive.length === 1 ? "1 selezionata" : `${attive.length} selezionate`}
            </span>
            {archiviate ? <Ripristina {...comune} /> : <Archivia {...comune} />}
            <Elimina {...comune} decide={decide} />
          </>
        )}
      </div>
      <Tabella colonne={["", "Data e ora", "Dipendente", "Ruolo", "Attività"]}>
        {righe.map((r) => (
          <tr key={r.id}>
            <td style={{ width: 34 }}>
              <input type="checkbox" aria-label={`Seleziona: ${r.azione}`} checked={!r.eliminazione && scelte.has(r.id)} disabled={!!r.eliminazione} onChange={() => cambia(r.id)} />
            </td>
            <td className="small">{r.quando}</td>
            <td>
              <b>{r.nome}</b>
            </td>
            <td className="small">{r.ruolo}</td>
            <td>
              {r.azione} {r.eliminazione && <Tag colore="red">{r.eliminazione}</Tag>}
              {r.archiviazione && <div className="small mut">Archiviata: {r.archiviazione}</div>}
            </td>
          </tr>
        ))}
        {righe.length === 0 && (
          <tr>
            <td colSpan={5} className="mut">
              {archiviate ? "Nessuna attività in archivio con questi filtri." : "Nessuna attività trovata con questi filtri."}
            </td>
          </tr>
        )}
      </Tabella>
    </>
  );
}
