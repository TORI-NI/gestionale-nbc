"use client";
import { useState } from "react";
import { AZIENDA } from "@/lib/dominio";
import { caricaBolla, chiAspetta } from "@/server/bolla";
import { Finestra, componi, useAzione, useChiudi } from "./azioni";
import { Icona } from "./icona";

// Documento di esempio: la lettura OCR è simulata, il carico in magazzino è reale.
const BOLLA = {
  numero: "F-9042",
  righe: [
    { codice: "GPU-4070S", nome: "RTX 4070 Super", qty: 2 },
    { codice: "PSU-850G", nome: "PSU 850W Gold", qty: 4 },
    { codice: "SSD-NV-2T", nome: "SSD NVMe 2TB", qty: 3 },
  ],
};

function Lettura() {
  const chiudi = useChiudi();
  const [fase, setFase] = useState<"attesa" | "scansione" | "letta">("attesa");
  const [serveA, setServeA] = useState<Record<string, string[]>>({});
  const [esegui, inCorso] = useAzione(caricaBolla);
  return (
    <div className="mdb ocr">
      <div className="docimg">
        <b>ALFA DISTRIBUZIONE SRL</b>
        <br />
        DDT N. {BOLLA.numero} del 12/12/2026
        <br />
        Dest: {AZIENDA.nome}
        <br />
        ----------------
        {BOLLA.righe.map((r) => (
          <div key={r.codice}>
            {r.qty}x {r.codice} ({r.nome})
          </div>
        ))}
        {fase === "scansione" && <div className="scan" />}
      </div>
      <div>
        <p className="small mut" style={{ marginTop: 0 }}>
          <b>Documento di esempio.</b> «Scansiona» simula la lettura della bolla; «Carica» aggiorna davvero le giacenze.
        </p>
        <div role="status">{fase === "letta" && <div className="alert a-grn">✓ Riconosciuti {BOLLA.righe.length} articoli: {BOLLA.righe.map((r) => `+${r.qty} ${r.nome}`).join(", ")}</div>}</div>
        {fase === "letta" &&
          BOLLA.righe.map((r) => (
            <div key={r.codice} className="small" style={{ marginTop: 6 }}>
              <b>{r.nome}</b> · serve a: {serveA[r.codice]?.join(" · ") ?? <span className="mut">nessun ordine o richiesta in attesa</span>}
            </div>
          ))}
        <div className="row" style={{ marginTop: 12 }}>
          <button
            type="button"
            className="btn"
            disabled={fase !== "attesa"}
            onClick={async () => {
              setFase("scansione");
              const [voci] = await Promise.all([chiAspetta(BOLLA.righe.map((r) => r.codice)).catch(() => ({})), new Promise((fatto) => setTimeout(fatto, 900))]);
              setServeA(voci);
              setFase("letta");
            }}
          >
            <Icona nome="scan" /> Scansiona con OCR
          </button>
          <button
            type="button"
            className="btn pri"
            disabled={fase !== "letta" || inCorso}
            onClick={() => esegui(componi({ numero: BOLLA.numero, righe: JSON.stringify(BOLLA.righe.map(({ codice, qty }) => ({ codice, qty }))) }), (e) => e.ok && chiudi())}
          >
            Carica pezzi in inventario
          </button>
        </div>
      </div>
    </div>
  );
}

export const CaricaBolla = () => (
  <Finestra titolo="Carica DDT fornitore con OCR (demo)" bottone="Carica bolla con OCR" icona="scan" larga>
    <Lettura />
  </Finestra>
);
