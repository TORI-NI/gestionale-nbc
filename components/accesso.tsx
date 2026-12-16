"use client";
import { useRef, useState } from "react";
import { NOME_RUOLO, type Ruolo } from "@/lib/dominio";
import { accedi, accediDemo, richiediSblocco } from "@/server/accesso";
import { Pulsante, useAzione } from "./azioni";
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

const DESCRIZIONE_DEMO: Record<Ruolo, string> = {
  ceo: "Approva sconti e richieste, vede tutto",
  comm: "Clienti, trattative e preventivi",
  mag: "Inventario, ordini, DDT e spedizioni",
  tec: "Assembla e collauda gli ordini",
  amm: "HR, permessi, account e commercialista",
};

/** Un pulsante per ruolo: si entra nella demo senza copiare email e password. */
export function AccessoDemo({ ruoli }: { ruoli: Ruolo[] }) {
  if (ruoli.length === 0) return null;
  return (
    <section className="demo-accesso" aria-labelledby="demo-titolo">
      <h2 id="demo-titolo">Prova la demo in un clic</h2>
      <p className="mut small">Scegli un ruolo: entri subito con l&apos;account di esempio.</p>
      <div className="demo-ruoli">
        {ruoli.map((r) => (
          <Pulsante key={r} azione={accediDemo} dati={{ ruolo: r }} classe="btn demo-ruolo">
            <b>{NOME_RUOLO[r]}</b>
            <span>{DESCRIZIONE_DEMO[r]}</span>
          </Pulsante>
        ))}
      </div>
      <p className="mut small demo-oppure">oppure accedi con le tue credenziali</p>
    </section>
  );
}
