"use client";
import { useRef, useState } from "react";
import { accedi, richiediSblocco } from "@/server/accesso";
import { useAzione } from "./azioni";
import { Campo } from "./ui";

export function ModuloAccesso() {
  const [esegui, inCorso] = useAzione(accedi);
  const [chiedi, inRichiesta] = useAzione(richiediSblocco);
  const [errore, setErrore] = useState("");
  // dopo un blocco permanente si può chiedere all'amministratore di sbloccare l'account (#63)
  const [bloccato, setBloccato] = useState(false);
  const [richiesta, setRichiesta] = useState("");
  const campoEmail = useRef<HTMLInputElement>(null);
  return (
    <form
      className="grid"
      onSubmit={(e) => {
        e.preventDefault();
        setErrore("");
        setRichiesta("");
        esegui(new FormData(e.currentTarget), (r) => {
          setBloccato(!r.ok && !!r.sblocco);
          if (!r.ok) setErrore(r.messaggio);
        });
      }}
    >
      <Campo etichetta="Email aziendale">
        <input ref={campoEmail} className="in" type="email" name="email" autoComplete="username" required autoFocus onChange={() => setBloccato(false)} />
      </Campo>
      <Campo etichetta="Password">
        <input className="in" type="password" name="password" autoComplete="current-password" required />
      </Campo>
      {errore && (
        <p className="errore" role="alert">
          {errore}
        </p>
      )}
      {bloccato &&
        (richiesta ? (
          <p className="alert a-blu" role="status">
            {richiesta}
          </p>
        ) : (
          <button
            type="button"
            className="btn warn"
            style={{ justifyContent: "center" }}
            disabled={inRichiesta}
            onClick={() => {
              const fd = new FormData();
              fd.set("email", campoEmail.current?.value ?? "");
              chiedi(fd, (r) => r.ok && setRichiesta(r.messaggio));
            }}
          >
            {inRichiesta ? "Invio richiesta…" : "Richiedi sblocco"}
          </button>
        ))}
      <button type="submit" className="btn pri" style={{ justifyContent: "center", height: 42 }} disabled={inCorso}>
        {inCorso ? "Accesso in corso…" : "Accedi"}
      </button>
    </form>
  );
}
