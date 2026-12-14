"use client";
export default function Errore({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="card empty">
      <h1>Questa pagina non si è caricata</h1>
      <p>I dati sono al sicuro. Può essere un problema momentaneo di connessione.</p>
      <button type="button" className="btn pri" onClick={reset}>
        Riprova
      </button>
    </div>
  );
}
