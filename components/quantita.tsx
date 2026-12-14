"use client";
import { useState } from "react";
import type { Azione } from "@/lib/esito";
import { componi, useAzione } from "./azioni";

const MAX = 9999;

/** Campo numerico con «Togli» e «Aggiungi»: sposta più pezzi con un solo movimento. */
export function QuantitaRapida({ azione, codice, nome }: { azione: Azione; codice: string; nome: string }) {
  const [esegui, inCorso] = useAzione(azione);
  const [qty, setQty] = useState("");
  const n = Number(qty);
  const valida = Number.isInteger(n) && n >= 1 && n <= MAX;
  const muovi = (segno: 1 | -1) => esegui(componi({ codice, delta: segno * n }), (esito) => esito.ok && setQty(""));

  return (
    <div style={{ display: "flex", gap: 4, justifyContent: "flex-end", marginTop: 6 }}>
      <input
        className="in"
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX}
        step={1}
        placeholder="Q.tà"
        aria-label={`Quantità da togliere o aggiungere per ${nome}`}
        value={qty}
        onChange={(e) => setQty(e.target.value)}
        style={{ width: 72, height: 30, fontSize: 12 }}
      />
      <button type="button" className="btn sm" disabled={!valida || inCorso} onClick={() => muovi(-1)} aria-label={`Togli la quantità indicata di ${nome}`}>
        Togli
      </button>
      <button type="button" className="btn sm" disabled={!valida || inCorso} onClick={() => muovi(1)} aria-label={`Aggiungi la quantità indicata di ${nome}`}>
        Aggiungi
      </button>
    </div>
  );
}
