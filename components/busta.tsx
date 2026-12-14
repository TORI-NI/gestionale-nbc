"use client";
import { AZIENDA } from "@/lib/dominio";
import { leggiBusta } from "@/server/aziendale";
import { Finestra, componi } from "./azioni";

export const ApriBusta = ({ id, nome, periodo, netto }: { id: number; nome: string; periodo: string; netto: string }) => (
  <Finestra titolo={`Cedolino · ${periodo}`} bottone="Apri cedolino" icona="dl" classe="btn sm pri" allApertura={() => void leggiBusta(componi({ id }))}>
    <div className="mdb">
      <div className="ddt">
        <h2>{AZIENDA.nome} — Prospetto Paga</h2>
        <p>
          Dipendente: <b>{nome}</b>
          <br />
          Periodo: <b>{periodo}</b>
          <br />
          Netto corrisposto: <b>{netto}</b>
        </p>
        <p className="small">Anteprima dimostrativa: il PDF originale sarà disponibile quando attiveremo il caricamento dei file.</p>
      </div>
    </div>
  </Finestra>
);
