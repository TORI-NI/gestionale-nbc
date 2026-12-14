"use client";
import { useState } from "react";
import { accedi } from "@/server/accesso";
import { useAzione } from "./azioni";
import { Campo } from "./ui";

export function ModuloAccesso() {
  const [esegui, inCorso] = useAzione(accedi);
  const [errore, setErrore] = useState("");
  return (
    <form
      className="grid"
      onSubmit={(e) => {
        e.preventDefault();
        setErrore("");
        esegui(new FormData(e.currentTarget), (r) => !r.ok && setErrore(r.messaggio));
      }}
    >
      <Campo etichetta="Email aziendale">
        <input className="in" type="email" name="email" autoComplete="username" required autoFocus />
      </Campo>
      <Campo etichetta="Password">
        <input className="in" type="password" name="password" autoComplete="current-password" required />
      </Campo>
      {errore && (
        <p className="errore" role="alert">
          {errore}
        </p>
      )}
      <button type="submit" className="btn pri" style={{ justifyContent: "center", height: 42 }} disabled={inCorso}>
        {inCorso ? "Accesso in corso…" : "Accedi"}
      </button>
    </form>
  );
}
