import type { Metadata } from "next";
import { db } from "@/db";
import { istante } from "@/lib/formato";
import { ordinePubblico } from "@/server/pubblico";

export const metadata: Metadata = { title: "Il tuo ordine", robots: { index: false, follow: false }, referrer: "no-referrer" };

const scheda: React.CSSProperties = { maxWidth: 520, margin: "32px auto", padding: "20px 18px" };

/** #106: pagina pubblica dell'ordine per il cliente. Niente accesso: la protegge il codice segreto del link. */
export default async function SeguiOrdine({ params, searchParams }: { params: Promise<{ codice: string }>; searchParams: Promise<{ c?: string }> }) {
  const codice = decodeURIComponent((await params).codice).slice(0, 40);
  const segreto = ((await searchParams).c ?? "").slice(0, 64);
  const o = await ordinePubblico(db(), codice, segreto);

  if (!o) {
    return (
      <main className="card" style={scheda}>
        <p className="small mut">NB Computers</p>
        <h1>Ordine non trovato</h1>
        <p>Il link non è valido o non è più attivo. Controlla di averlo copiato per intero, oppure chiedi a NB Computers un link nuovo.</p>
      </main>
    );
  }

  return (
    <main className="card" style={scheda}>
      <p className="small mut">NB Computers</p>
      <h1 style={{ marginBottom: 2 }}>Ordine {o.codice}</h1>
      <p className="small mut" style={{ marginTop: 0 }}>
        {o.titolo} · {o.cliente}
      </p>
      <p>
        <span className={`tag ${o.concluso ? "t-grn" : "t-blu"}`}>{o.stato}</span>
      </p>

      {o.nota && (
        <div className="alert a-amb" style={{ margin: "14px 0" }}>
          <span>
            <b>Messaggio da NB Computers:</b> {o.nota}
          </span>
        </div>
      )}

      <ol aria-label="Avanzamento dell'ordine" style={{ listStyle: "none", padding: 0, margin: "16px 0", display: "grid", gap: 10 }}>
        {o.passi.map((p) => (
          <li key={p.nome} aria-current={p.attuale ? "step" : undefined} style={{ display: "flex", alignItems: "center", gap: 10, fontWeight: p.attuale ? 600 : 400, opacity: p.fatto ? 1 : 0.55 }}>
            <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", border: "1px solid currentColor", fontSize: 12 }}>
              {p.fatto ? "✓" : ""}
            </span>
            {p.nome}
          </li>
        ))}
      </ol>

      {o.spedizione && (
        <p className="alert">
          <span>
            Spedito con <b>{o.spedizione.corriere}</b>
            {o.spedizione.tracking && (
              <>
                {" "}
                · tracking <b>{o.spedizione.tracking}</b>
              </>
            )}
          </span>
        </p>
      )}

      <h2 style={{ fontSize: 16 }}>Cronologia</h2>
      <ul style={{ paddingLeft: 18 }}>
        {o.cronologia.map((c) => (
          <li key={`${c.testo}-${c.quando.getTime()}`} className="small">
            {istante(c.quando)} · {c.testo}
          </li>
        ))}
      </ul>
      <p className="small mut" style={{ marginTop: 16 }}>
        Questa pagina è privata: non condividere il link. Per domande contatta NB Computers.
      </p>
    </main>
  );
}
