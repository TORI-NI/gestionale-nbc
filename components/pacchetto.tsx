"use client";
import { Finestra, useChiudi } from "./azioni";

const FORMATI = [
  { valore: "csv", testo: "CSV", aiuto: "si apre con Excel" },
  { valore: "json", testo: "JSON", aiuto: "per il software dello studio" },
] as const;

function SceltaFormato({ mese }: { mese: string }) {
  const chiudi = useChiudi();
  return (
    // GET semplice: il server risponde con un allegato e la pagina non cambia
    <form method="get" action="/commercialista/pacchetto" onSubmit={() => setTimeout(chiudi)}>
      <input type="hidden" name="mese" value={mese} />
      <div className="mdb">
        <p className="nota">Preventivi accettati, permessi e ferie approvati e DDT emessi nel mese: gli stessi dati in tutti e due i formati.</p>
        <fieldset style={{ border: 0, margin: 0, padding: 0 }}>
          <legend className="small mut" style={{ fontWeight: 600, marginBottom: 4 }}>
            Formato del file
          </legend>
          {FORMATI.map((f, i) => (
            <label key={f.valore} className="chk">
              <input type="radio" name="formato" value={f.valore} defaultChecked={i === 0} />
              <b>{f.testo}</b>
              <span className="small mut">{f.aiuto}</span>
            </label>
          ))}
        </fieldset>
      </div>
      <div className="mdf">
        <button type="button" className="btn" onClick={chiudi}>
          Annulla
        </button>
        <button type="submit" className="btn pri">
          Scarica
        </button>
      </div>
    </form>
  );
}

/** Un solo pulsante per il pacchetto del commercialista: il formato si sceglie nella finestra. */
export const ScaricaPacchetto = ({ mese }: { mese: string }) => (
  <Finestra titolo="Scarica il pacchetto per il commercialista" bottone="Scarica pacchetto" icona="dl" classe="btn pri">
    <SceltaFormato mese={mese} />
  </Finestra>
);
