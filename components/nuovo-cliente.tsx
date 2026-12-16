"use client";
import { useState } from "react";
import { CANALI_CLIENTE, TIPI_CLIENTE } from "@/lib/dominio";
import { creaCliente } from "@/server/commerciale";
import { FinestraModulo } from "./azioni";
import { Campo, Segmenti, Sezione } from "./ui";

/** Prima ciò che serve per registrare il contatto, in fondo i dati che si possono completare dopo (#64). */
function CampiCliente() {
  const [tipo, setTipo] = useState<string>(TIPI_CLIENTE[0]);
  const azienda = tipo === "Azienda";
  return (
    <>
      <div className="sez">
        <Segmenti etichetta="Tipo di cliente" name="tipo" valore={tipo} cambia={setTipo} voci={TIPI_CLIENTE.map((t) => ({ valore: t, testo: t }))} />
        <div style={{ marginTop: 14 }}>
          <Campo etichetta={azienda ? "Ragione sociale *" : "Nome e cognome *"}>
            <input className="in forte" name="nome" required autoFocus placeholder={azienda ? "Es. TechDesign Srl" : "Es. Anna Rossi"} />
          </Campo>
        </div>
      </div>
      <Sezione titolo="Contatti">
        <Campo etichetta="Telefono *">
          <input className="in" type="tel" name="telefono" required placeholder="055 ..." />
        </Campo>
        <Campo etichetta="Email *">
          <input className="in" type="email" name="email" required placeholder="info@..." />
        </Campo>
        <Campo etichetta="Canale di provenienza *" largo>
          <select className="in" name="canale" required defaultValue="">
            <option value="" disabled>
              Scegli…
            </option>
            {CANALI_CLIENTE.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Campo>
      </Sezione>
      <Sezione titolo="Consegna e fatturazione" nota="Anche dopo: finché mancano, il cliente resta «Da completare»" dopo>
        <Campo etichetta="Indirizzo di consegna" largo>
          <input className="in" name="indirizzo" />
        </Campo>
        {/* i campi dell'altro tipo restano montati ma spenti: cambiando idea si ritrova ciò che si era scritto, e non si invia */}
        <fieldset className="grid g2 largo" disabled={!azienda} hidden={!azienda}>
          <Campo etichetta="Partita IVA">
            <input className="in" name="piva" inputMode="numeric" placeholder="11 cifre" />
          </Campo>
          <Campo etichetta="Codice SDI / PEC">
            <input className="in" name="sdi" />
          </Campo>
        </fieldset>
        <fieldset className="grid largo" disabled={azienda} hidden={azienda}>
          <Campo etichetta="Codice fiscale">
            <input className="in" name="codiceFiscale" style={{ textTransform: "uppercase" }} placeholder="16 caratteri" />
          </Campo>
        </fieldset>
      </Sezione>
    </>
  );
}

export const NuovoCliente = () => (
  <FinestraModulo titolo="Nuovo cliente" sotto="Bastano i campi con * per registrare il contatto" bottone="+ Nuovo cliente" classe="btn pri" azione={creaCliente} invia="Salva cliente">
    <CampiCliente />
  </FinestraModulo>
);
