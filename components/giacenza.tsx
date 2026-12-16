"use client";
import { useState } from "react";
import { rettificaGiacenza } from "@/server/operativo";
import { FinestraModulo } from "./azioni";
import { Campo } from "./ui";

const MAX = 9999;

/** Campi della finestra: il server riceve la variazione, chi compila vede subito la giacenza che ne risulta. */
function CampiGiacenza({ qty }: { qty: number }) {
  const [togli, setTogli] = useState(false);
  const [pezzi, setPezzi] = useState("");
  const n = Number(pezzi);
  const delta = Number.isInteger(n) && n >= 1 && n <= MAX ? (togli ? -n : n) : 0;
  return (
    <>
      <div className="grid g2">
        <Campo etichetta="Operazione">
          <select className="in" value={togli ? "togli" : "aggiungi"} onChange={(e) => setTogli(e.target.value === "togli")}>
            <option value="aggiungi">Aggiungi pezzi</option>
            <option value="togli" disabled={qty === 0}>
              Togli pezzi
            </option>
          </select>
        </Campo>
        <Campo etichetta="Quantità *">
          <input className="in" type="number" inputMode="numeric" min={1} max={togli ? qty : MAX} step={1} required autoFocus value={pezzi} onChange={(e) => setPezzi(e.target.value)} />
        </Campo>
      </div>
      <div style={{ marginTop: 10 }}>
        <Campo etichetta="Motivo" aiuto="Facoltativo: resta scritto nei movimenti, es. pezzo difettoso, conteggio sbagliato">
          <input className="in" name="motivo" maxLength={120} />
        </Campo>
      </div>
      <input type="hidden" name="delta" value={delta} />
      <p style={{ margin: "14px 0 0" }} aria-live="polite">
        Giacenza: <b>{qty} pz</b>
        {delta !== 0 && qty + delta >= 0 && (
          <>
            {" "}
            → <b>{qty + delta} pz</b>
          </>
        )}
      </p>
    </>
  );
}

/** Un solo pulsante per correggere la giacenza: quantità, verso e motivo si scelgono nella finestra. */
export const AggiornaGiacenza = ({ codice, nome, qty, classe = "btn" }: { codice: string; nome: string; qty: number; classe?: string }) => (
  <FinestraModulo titolo={`Aggiorna giacenza · ${nome}`} bottone="Aggiorna giacenza" nomeAccessibile={`Aggiorna la giacenza di ${nome}`} classe={classe} azione={rettificaGiacenza} dati={{ codice }} invia="Salva giacenza">
    <CampiGiacenza qty={qty} />
  </FinestraModulo>
);
