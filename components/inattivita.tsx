"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { AVVISO_INATTIVITA_MS, INATTIVITA_MS, SEGNALA_OGNI_MS } from "@/lib/accessi";
import { esciPerInattivita } from "@/server/accesso";

/** Condivisa tra le schede aperte: chi lavora in una scheda non viene scollegato dalle altre. */
const CHIAVE = "gestionale:ultima-attivita";
const EVENTI = ["pointerdown", "keydown", "wheel", "touchstart"] as const;

function leggi(riserva: number) {
  try {
    return Number(localStorage.getItem(CHIAVE)) || riserva;
  } catch {
    return riserva;
  }
}

/**
 * Scadenza per inattività (#63): dopo 19 minuti senza clic né tasti avvisa, al 20° esce.
 * Il server controlla anche da solo l'ultima attività, così la regola vale pure a pagina chiusa.
 */
export function ControlloInattivita() {
  const [restano, setRestano] = useState<number | null>(null);
  const ultima = useRef(Date.now());
  const segnalata = useRef(0);
  const finestra = useRef<HTMLDialogElement>(null);
  const uscita = useRef<HTMLFormElement>(null);
  const chiusa = useRef(false);

  const esci = useCallback(() => {
    if (chiusa.current) return;
    chiusa.current = true;
    uscita.current?.requestSubmit();
  }, []);

  const segnala = useCallback(async () => {
    segnalata.current = Date.now();
    try {
      const r = await fetch("/attivita", { method: "POST", cache: "no-store", headers: { accept: "application/json" } });
      const esito = r.headers.get("content-type")?.includes("json") ? ((await r.json()) as { attiva?: boolean }) : null;
      if (esito?.attiva === false) esci();
    } catch {
      // rete assente: riprova al prossimo clic
    }
  }, [esci]);

  const attivita = useCallback(() => {
    const ora = Date.now();
    ultima.current = ora;
    try {
      localStorage.setItem(CHIAVE, String(ora));
    } catch {}
    if (ora - segnalata.current >= SEGNALA_OGNI_MS) void segnala();
  }, [segnala]);

  useEffect(() => {
    attivita(); // aprire una pagina è già attività
    for (const e of EVENTI) document.addEventListener(e, attivita, { passive: true, capture: true });
    const controlla = () => {
      const ferma = Date.now() - leggi(ultima.current);
      if (ferma >= INATTIVITA_MS) esci();
      else setRestano(ferma >= AVVISO_INATTIVITA_MS ? Math.ceil((INATTIVITA_MS - ferma) / 1000) : null);
    };
    const timer = setInterval(controlla, 1000);
    document.addEventListener("visibilitychange", controlla);
    return () => {
      for (const e of EVENTI) document.removeEventListener(e, attivita, { capture: true });
      clearInterval(timer);
      document.removeEventListener("visibilitychange", controlla);
    };
  }, [attivita, esci]);

  useEffect(() => {
    const d = finestra.current;
    if (!d) return;
    if (restano !== null && !d.open) d.showModal();
    if (restano === null && d.open) d.close();
  }, [restano]);

  const minuti = restano === null ? "" : `${Math.floor(restano / 60)}:${String(restano % 60).padStart(2, "0")}`;
  return (
    <>
      <form ref={uscita} action={esciPerInattivita} hidden />
      <dialog ref={finestra} className="md" aria-label="Sessione in scadenza" onCancel={(e) => e.preventDefault()}>
        <div className="mdh">
          <h2 style={{ margin: 0 }}>Sessione in scadenza</h2>
        </div>
        <div className="mdb">
          <p style={{ margin: 0 }}>
            Non ci sono attività da quasi 20 minuti. Per sicurezza la sessione si chiude tra <b>{minuti}</b>.
          </p>
        </div>
        <div className="mdf">
          <button type="button" className="btn" onClick={esci}>
            Esci ora
          </button>
          <button type="button" className="btn pri" autoFocus onClick={attivita}>
            Resta connesso
          </button>
        </div>
      </dialog>
    </>
  );
}
