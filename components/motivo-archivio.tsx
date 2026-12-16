"use client";
import { useState } from "react";
import { ALTRO_MOTIVO, MOTIVI_ARCHIVIO, type TipoScheda } from "@/lib/dominio";
import { Campo } from "./ui";

/** Motivo dell'archiviazione da scegliere, con i dettagli a parole: obbligatori solo con «Altro». */
export function CampiMotivo({ tipo }: { tipo: TipoScheda }) {
  const [altro, setAltro] = useState(false);
  return (
    <div className="grid">
      <Campo etichetta="Motivo *">
        <select className="in" name="motivo" required defaultValue="" onChange={(e) => setAltro(e.target.value === ALTRO_MOTIVO)}>
          <option value="" disabled>
            Scegli…
          </option>
          {MOTIVI_ARCHIVIO[tipo].map((m) => (
            <option key={m}>{m}</option>
          ))}
        </select>
      </Campo>
      <Campo etichetta={altro ? "Spiega il motivo *" : "Dettagli (facoltativi)"}>
        <textarea className="in" name="dettagli" required={altro} maxLength={300} rows={2} />
      </Campo>
    </div>
  );
}
