"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { LETTURA_VUOTA, type StatoLettura, codiceLetto, nuovaLettura, trovaVoce } from "@/lib/lettura";
import { mostra } from "./toast";

/* ---------- #101: lettura del codice a barre con la fotocamera del telefono, dal sito ---------- */

// BarcodeDetector c'è in Chrome per Android, non ancora in Safari: lì si usa ZXing.
type Rilevatore = { detect(sorgente: HTMLVideoElement): Promise<{ rawValue: string }[]> };
type CostruttoreRilevatore = { new (opzioni?: { formats: string[] }): Rilevatore; getSupportedFormats?: () => Promise<string[]> };
const FORMATI = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code"];

function messaggioErrore(e: unknown) {
  const nome = e instanceof DOMException ? e.name : "";
  if (nome === "NotAllowedError" || nome === "SecurityError") return "Permesso per la fotocamera negato. Consentilo nelle impostazioni del browser, oppure scrivi il codice a mano.";
  if (nome === "NotFoundError" || nome === "OverconstrainedError") return "Nessuna fotocamera trovata su questo dispositivo. Scrivi il codice a mano.";
  if (nome === "NotReadableError") return "La fotocamera è usata da un'altra app. Chiudila e riprova.";
  return "Non riesco ad avviare la fotocamera. Scrivi il codice a mano.";
}

/**
 * Pulsante «Usa la fotocamera»: apre la fotocamera posteriore, legge il codice e chiama `quandoLetto`.
 * Il codice vale solo se viene letto uguale due volte di fila. Tutto resta nel browser: nessuna foto viene salvata.
 */
export function Fotocamera({ etichetta = "Usa la fotocamera", titolo = "Inquadra il codice a barre", quandoLetto }: { etichetta?: string; titolo?: string; quandoLetto: (codice: string) => void }) {
  const [aperta, setAperta] = useState(false);
  const [errore, setErrore] = useState("");
  const video = useRef<HTMLVideoElement>(null);
  const lettura = useRef<StatoLettura>(LETTURA_VUOTA);
  const callback = useRef(quandoLetto);
  callback.current = quandoLetto;

  useEffect(() => {
    if (!aperta) return;
    let finito = false;
    let flusso: MediaStream | undefined;
    let intervallo: ReturnType<typeof setInterval> | undefined;
    let controlli: { stop(): void } | undefined;
    lettura.current = LETTURA_VUOTA;

    const gestisci = (testo: string) => {
      const codice = codiceLetto(testo);
      if (!codice || finito) return;
      const r = nuovaLettura(lettura.current, codice);
      lettura.current = r.stato;
      if (!r.confermato) return;
      finito = true;
      navigator.vibrate?.(80);
      setAperta(false);
      callback.current(codice);
    };

    (async () => {
      try {
        if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
          setErrore("Questo browser non permette di usare la fotocamera qui. Scrivi il codice a mano.");
          return;
        }
        flusso = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
        const v = video.current;
        if (finito || !v) return;
        v.srcObject = flusso;
        await v.play();

        const Nativo = (globalThis as unknown as { BarcodeDetector?: CostruttoreRilevatore }).BarcodeDetector;
        const supportati = Nativo ? await Nativo.getSupportedFormats?.().catch(() => []) : [];
        const formati = FORMATI.filter((f) => supportati?.includes(f));
        if (Nativo && formati.length) {
          const rilevatore = new Nativo({ formats: formati });
          intervallo = setInterval(async () => {
            if (v.readyState < 2) return;
            try {
              for (const c of await rilevatore.detect(v)) gestisci(c.rawValue);
            } catch {
              // fotogramma non leggibile: si riprova al prossimo
            }
          }, 250);
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          if (finito) return;
          controlli = await new BrowserMultiFormatReader().decodeFromVideoElement(v, (risultato) => {
            if (risultato) gestisci(risultato.getText());
          });
        }
      } catch (e) {
        if (!finito) setErrore(messaggioErrore(e));
      }
    })();

    return () => {
      finito = true;
      if (intervallo) clearInterval(intervallo);
      controlli?.stop();
      flusso?.getTracks().forEach((t) => t.stop());
    };
  }, [aperta]);

  const chiudi = () => {
    setAperta(false);
    setErrore("");
  };

  return (
    <>
      <button
        type="button"
        className="btn"
        onClick={() => {
          setErrore("");
          setAperta(true);
        }}
      >
        📷 {etichetta}
      </button>
      {aperta && (
        <div role="dialog" aria-modal="true" aria-label={titolo} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,.85)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, padding: 16 }}>
          <p style={{ color: "#fff", margin: 0, textAlign: "center" }}>{titolo}</p>
          {errore ? (
            <p role="alert" style={{ color: "#fff", background: "#a32d2d", padding: "10px 14px", borderRadius: 8, maxWidth: 420, textAlign: "center" }}>
              {errore}
            </p>
          ) : (
            <div style={{ position: "relative", width: "min(92vw, 480px)" }}>
              <video ref={video} playsInline muted style={{ width: "100%", borderRadius: 12, background: "#000" }} />
              <div aria-hidden="true" style={{ position: "absolute", left: "10%", right: "10%", top: "45%", height: 2, background: "#e24b4a", boxShadow: "0 0 8px #e24b4a" }} />
            </div>
          )}
          <button type="button" className="btn" onClick={chiudi}>
            Chiudi
          </button>
        </div>
      )}
    </>
  );
}

/** Inventario: la fotocamera apre la pagina di scansione, che porta alla scheda dell'articolo. */
export function ScansioneFotocamera() {
  const router = useRouter();
  return <Fotocamera quandoLetto={(codice) => router.push(`/inventario/scansiona?ean=${encodeURIComponent(codice)}`)} />;
}

/** Evidenzia per qualche secondo la riga trovata e la porta a schermo. */
function evidenzia(id: string) {
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  el.style.outline = "3px solid #2e809d";
  el.style.outlineOffset = "-3px";
  setTimeout(() => {
    el.style.outline = "";
    el.style.outlineOffset = "";
  }, 3000);
  return true;
}

/** Ordine (tecnico e magazzino): la fotocamera trova il pezzo tra le righe dell'ordine. */
export function TrovaPezzo({ voci }: { voci: { riga: number; codice: string; ean: string | null }[] }) {
  return (
    <Fotocamera
      etichetta="Trova pezzo"
      titolo="Inquadra il codice a barre del pezzo"
      quandoLetto={(codice) => {
        const v = trovaVoce(voci, codice);
        if (v && evidenzia(`riga-${v.riga}`)) mostra({ ok: true, messaggio: `Trovato: ${v.codice}` });
        else mostra({ ok: false, messaggio: `Il codice ${codice} non è tra i pezzi di questo ordine.` });
      }}
    />
  );
}
