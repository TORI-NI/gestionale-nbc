import type { Metadata } from "next";
import { Link } from "@/components/link";
import { type Classe, DESCRIZIONE_CLASSE, analizzaVendite, valutaClienti } from "@/lib/analisi";
import type { Colore } from "@/lib/dominio";
import { euro, isoData, mese } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { Esporta, Kpi, Tabella, Tag, Testata } from "@/components/ui";
import { preventiviPerAnalisi } from "@/server/esportazioni";

export const metadata: Metadata = { title: "Analisi vendite" };

const COLORE_CLASSE: Record<Classe, Colore> = { A: "grn", B: "blu", C: "amb", D: "gry" };
const pct = (n: number) => `${n.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`;

export default async function Pagina() {
  await richiediPersona("/analisi");
  const elenco = await preventiviPerAnalisi();
  const { totale, perMese, perCommerciale } = analizzaVendite(elenco);
  const valutati = valutaClienti(elenco, isoData(new Date()));
  const massimoMese = Math.max(1, ...perMese.map((m) => m.venduto));
  const perClasse = (c: Classe) => valutati.filter((v) => v.classe === c).length;

  return (
    <>
      <Testata sezione="/analisi" titolo="Analisi vendite" sotto="Imponibile dei preventivi accettati, alla data dell'ordine">
        <Esporta tipo="vendite" testo="Esporta vendite" />
        <Esporta tipo="valutazione" testo="Esporta valutazione clienti" />
      </Testata>

      <div className="grid g4" style={{ marginBottom: 14 }}>
        <Kpi etichetta="Venduto" valore={euro(totale.venduto)} sotto={`${totale.accettati} preventivi accettati`} icona="euro" colore="grn" />
        <Kpi etichetta="Margine" valore={euro(totale.margine)} sotto={`${pct(totale.marginePercento)} sul venduto`} icona="check" colore="blu" />
        <Kpi etichetta="Conversione" valore={pct(totale.conversione)} sotto={`${totale.accettati} accettati · ${totale.rifiutati} non accettati`} icona="trattative" colore="vio" />
        <Kpi etichetta="In trattativa" valore={euro(totale.inTrattativa)} sotto={`${totale.aperti} preventivi aperti`} icona="preventivi" colore="amb" />
      </div>

      <div className="grid g2" style={{ marginBottom: 14 }}>
        <div className="card">
          <h2>Venduto per mese</h2>
          {perMese.length === 0 && <div className="empty">Ancora nessun preventivo.</div>}
          <div className="barre">
            {perMese.map((m) => (
              <div key={m.chiave} className="barra-riga">
                <span>{mese(m.chiave)}</span>
                <div className="barra-traccia" aria-hidden>
                  <i style={{ width: `${(m.venduto / massimoMese) * 100}%` }} />
                </div>
                <b>{euro(m.venduto)}</b>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h2>Per commerciale</h2>
          {perCommerciale.map((c) => (
            <div key={c.chiave} className="row" style={{ justifyContent: "space-between", padding: "6px 0", borderBottom: "1px solid var(--line)" }}>
              <span>
                <b>{c.chiave}</b>
                <span className="small mut"> · {c.accettati}/{c.preventivi} accettati · conversione {pct(c.conversione)}</span>
              </span>
              <b>{euro(c.venduto)}</b>
            </div>
          ))}
        </div>
      </div>

      <div className="hrow" style={{ marginTop: 8 }}>
        <h2 style={{ margin: 0 }}>Valutazione clienti</h2>
        {(["A", "B", "C", "D"] as const).map((c) => (
          <Tag key={c} colore={COLORE_CLASSE[c]}>
            {c}: {perClasse(c)}
          </Tag>
        ))}
      </div>
      <p className="small mut" style={{ margin: "4px 0 10px" }}>
        Punteggio 0–100: quanto compra (35), quanti preventivi accetta (20), quanto è veloce a decidere (15: fino a 7 giorni pieno, 45 o più zero), margine (15) e acquisto recente (15). A ≥ 70 · B ≥ 45 · C sotto · D senza acquisti.
      </p>
      <Tabella colonne={["Cliente", "Classe", { testo: "Punteggio", n: true }, { testo: "Venduto", n: true }, { testo: "Accettati", n: true }, { testo: "Giorni per decidere", n: true }, { testo: "Margine", n: true }, "Ultimo acquisto"]}>
        {valutati.length === 0 && (
          <tr>
            <td colSpan={8} className="mut">
              Nessun cliente con preventivi.
            </td>
          </tr>
        )}
        {valutati.map((c) => (
          <tr key={c.codice}>
            <td data-l="Cliente">
              <Link href={`/clienti/${c.codice}`}>
                <b>{c.nome}</b>
              </Link>
            </td>
            <td data-l="Classe" title={DESCRIZIONE_CLASSE[c.classe]}>
              <Tag colore={COLORE_CLASSE[c.classe]}>{c.classe}</Tag>
            </td>
            <td data-l="Punteggio" className="n">{c.punteggio}</td>
            <td data-l="Venduto" className="n">{euro(c.venduto)}</td>
            <td data-l="Accettati" className="n">
              {c.accettati}/{c.preventivi}
            </td>
            <td data-l="Giorni per decidere" className="n">{c.giorniDecisione ?? "—"}</td>
            <td data-l="Margine" className="n">{c.accettati ? pct(c.marginePercento) : "—"}</td>
            <td data-l="Ultimo acquisto">{c.ultimoAcquisto ? c.ultimoAcquisto.split("-").reverse().join("/") : "—"}</td>
          </tr>
        ))}
      </Tabella>
    </>
  );
}
