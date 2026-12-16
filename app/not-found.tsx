import { Link } from "@/components/link";

export default function NonTrovata() {
  return (
    <div className="foglio">
      <div className="card empty">
        <h1>Pagina non trovata</h1>
        <p>Il collegamento non è valido, oppure l&apos;elemento non è visibile con il tuo ruolo.</p>
        <Link className="btn pri" href="/">
          Torna alla panoramica
        </Link>
      </div>
    </div>
  );
}
