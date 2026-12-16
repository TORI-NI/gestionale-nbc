"use client";
import { useEffect, useState } from "react";
import { type Passo, chiaveVisita } from "@/lib/visita";
import { Link } from "./link";

/**
 * Visita guidata per ruolo: si apre da sola al primo accesso di ogni persona (ricordato nel browser)
 * e si riapre con il pulsante «?» in alto.
 */
export function VisitaGuidata({ personaId, passi }: { personaId: number; passi: Passo[] }) {
  const [indice, setIndice] = useState<number | null>(null);
  const chiave = chiaveVisita(personaId);

  useEffect(() => {
    try {
      if (!localStorage.getItem(chiave)) setIndice(0);
    } catch {
      // archivio del browser non disponibile (navigazione privata rigida): la visita resta a richiesta
    }
  }, [chiave]);

  const chiudi = () => {
    setIndice(null);
    try {
      localStorage.setItem(chiave, new Date().toISOString());
    } catch {}
  };

  useEffect(() => {
    if (indice === null) return;
    const tasti = (e: KeyboardEvent) => {
      if (e.key === "Escape") chiudi();
      if (e.key === "ArrowRight") setIndice((i) => (i === null ? i : Math.min(i + 1, passi.length - 1)));
      if (e.key === "ArrowLeft") setIndice((i) => (i === null ? i : Math.max(i - 1, 0)));
    };
    document.addEventListener("keydown", tasti);
    return () => document.removeEventListener("keydown", tasti);
  });

  const passo = indice === null ? undefined : passi[indice];
  return (
    <>
      <button type="button" className="btn icn" aria-label="Guida del gestionale" title="Guida" onClick={() => setIndice(0)}>
        ?
      </button>
      {passo && indice !== null && (
        <div className="visita-fondo" onClick={(e) => e.target === e.currentTarget && chiudi()}>
          <div className="visita" role="dialog" aria-modal="true" aria-labelledby="visita-titolo">
            <div className="passo">
              Passo {indice + 1} di {passi.length}
            </div>
            <h2 id="visita-titolo">{passo.titolo}</h2>
            <p>{passo.testo}</p>
            <div className="punti" aria-hidden>
              {passi.map((_, i) => (
                <i key={i} className={i === indice ? "on" : ""} />
              ))}
            </div>
            <div className="azioni">
              <button type="button" className="btn salta" onClick={chiudi}>
                Salta la guida
              </button>
              {passo.href && (
                <Link className="btn" href={passo.href} onClick={chiudi}>
                  Apri la sezione
                </Link>
              )}
              {indice > 0 && (
                <button type="button" className="btn" onClick={() => setIndice(indice - 1)}>
                  Indietro
                </button>
              )}
              {indice < passi.length - 1 ? (
                <button type="button" className="btn pri" autoFocus onClick={() => setIndice(indice + 1)}>
                  Avanti
                </button>
              ) : (
                <button type="button" className="btn pri" autoFocus onClick={chiudi}>
                  Inizia a lavorare
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
