"use client";
import { useState } from "react";
import type { Azione } from "@/lib/esito";
import { type ArticoloDaContare, differenzeInventario } from "@/lib/inventario";
import { componi, useAzione } from "./azioni";

/** Modulo dell'inventario fisico: si scrivono i pezzi contati, si controlla il riepilogo, si conferma. */
export function ConteggioInventario({ articoli, azione }: { articoli: ArticoloDaContare[]; azione: Azione }) {
  const [scritti, setScritti] = useState<Record<string, string>>({});
  const [esegui, inCorso] = useAzione(azione);
  const { differenze, errori, contati, nonContati } = differenzeInventario(articoli, scritti);
  const confermabile = contati > 0 && errori.length === 0 && !inCorso;

  const conferma = () => {
    const righe = articoli
      .filter((a) => (scritti[a.codice] ?? "").trim() !== "")
      .map((a) => ({ codice: a.codice, sistema: a.qty, contati: Number(scritti[a.codice]) }));
    esegui(componi({ righe: JSON.stringify(righe) }));
  };

  return (
    <div className="grid side2">
      <div className="card p0 scorri">
        <table className="stack">
          <thead>
            <tr>
              <th>Codice</th>
              <th>Articolo</th>
              <th className="n">Nel sistema</th>
              <th className="n">Contati</th>
            </tr>
          </thead>
          <tbody>
            {articoli.map((a) => (
              <tr key={a.codice}>
                <td className="small mut">{a.codice}</td>
                <td>{a.nome}</td>
                <td className="n">{a.qty} pz</td>
                <td className="n">
                  <input
                    className="in"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={1}
                    aria-label={`Pezzi contati di ${a.nome}`}
                    value={scritti[a.codice] ?? ""}
                    onChange={(e) => setScritti({ ...scritti, [a.codice]: e.target.value })}
                    style={{ width: 90, height: 32 }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card" style={{ alignSelf: "start", position: "sticky", top: 16 }}>
        <h2>Riepilogo</h2>
        <p className="small mut">
          Contati {contati} di {articoli.length} articoli · non contati {nonContati}
        </p>
        {errori.length > 0 && <p className="ko-i">Quantità non valida per: {errori.join(", ")}. Serve un numero intero da 0 in su.</p>}
        {differenze.length === 0 ? (
          <p className="small">{contati ? "Nessuna differenza: le giacenze corrispondono." : "Scrivi i pezzi contati per vedere le differenze."}</p>
        ) : (
          <ul aria-label="Differenze da correggere" style={{ paddingLeft: 18 }}>
            {differenze.map((d) => (
              <li key={d.codice}>
                {d.nome}: sistema {d.sistema}, contati {d.contati} → <b className={d.delta > 0 ? "ok-i" : "ko-i"}>{d.delta > 0 ? `+${d.delta}` : d.delta}</b>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="btn pri" disabled={!confermabile} onClick={conferma} style={{ marginTop: 12 }}>
          {differenze.length ? `Conferma e correggi ${differenze.length} ${differenze.length === 1 ? "articolo" : "articoli"}` : "Conferma inventario"}
        </button>
        <p className="nota" style={{ marginTop: 8 }}>
          Per ogni differenza si registra un movimento «Inventario fisico del giorno». Se nel frattempo una giacenza cambia, non si corregge nulla e te lo segnala.
        </p>
      </div>
    </div>
  );
}
