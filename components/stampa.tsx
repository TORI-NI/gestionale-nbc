"use client";
import { Icona } from "./icona";

export const BottoneStampa = () => (
  <div className="row non-stampare" style={{ marginBottom: 14 }}>
    <button type="button" className="btn pri" onClick={() => window.print()}>
      <Icona nome="print" /> Stampa / Salva PDF
    </button>
  </div>
);
