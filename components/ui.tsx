import Link from "next/link";
import type { ReactNode } from "react";
import { type Colore, NOME_RUOLO, type Ruolo, coloreStato } from "@/lib/dominio";
import { iniziali, istante } from "@/lib/formato";
import { Icona, type NomeIcona } from "./icona";

export const Tag = ({ colore = "gry", children }: { colore?: Colore; children: ReactNode }) => <span className={`tag t-${colore}`}>{children}</span>;
export const Stato = ({ valore }: { valore: string }) => <Tag colore={coloreStato(valore)}>{valore}</Tag>;

const SFONDO: Record<Ruolo, string> = { ceo: "#1e3a5f", comm: "#2e809d", mag: "#c2702e", tec: "#7a4cc2", amm: "#2e9d5b" };
export const Avatar = ({ persona }: { persona: { nome: string; ruolo: Ruolo } }) => (
  <span className="av" style={{ background: SFONDO[persona.ruolo] }} title={`${persona.nome} · ${NOME_RUOLO[persona.ruolo]}`}>
    {iniziali(persona.nome)}
  </span>
);

export function Testata({ briciole, titolo, indietro, sotto, accanto, children }: { briciole: string; titolo: string; indietro?: string; sotto?: string; accanto?: ReactNode; children?: ReactNode }) {
  return (
    <>
      <div className="crumb">{briciole}</div>
      <div className="hrow">
        {indietro && (
          <Link className="btn sm" href={indietro} aria-label="Torna all'elenco">
            ←
          </Link>
        )}
        <h1>{titolo}</h1>
        {accanto}
        {sotto && <span className="small mut">{sotto}</span>}
        <span className="sp" />
        {children}
      </div>
    </>
  );
}

/** Gruppo di campi di una finestra, con un titolo; `dopo` per quelli che possono aspettare. */
export const Sezione = ({ titolo, nota, dopo, children }: { titolo: string; nota?: string; dopo?: boolean; children: ReactNode }) => (
  <div role="group" aria-label={titolo} className={dopo ? "sez dopo" : "sez"}>
    <h3>
      {titolo}
      {nota && <small>{nota}</small>}
    </h3>
    <div className="grid g2">{children}</div>
  </div>
);

/** Poche alternative tutte in vista, una sola attiva; `colore` distingue gli esiti. */
export const Segmenti = ({ etichetta, name, voci, valore, cambia }: { etichetta: string; name: string; voci: { valore: string; testo: string; colore?: Colore; disabled?: boolean }[]; valore: string; cambia?: (valore: string) => void }) => (
  <div role="radiogroup" aria-label={etichetta} className="seg">
    {voci.map((v) => (
      <label key={v.valore} className={v.colore && `t-${v.colore}`}>
        <input type="radio" name={name} value={v.valore} defaultChecked={v.valore === valore} disabled={v.disabled} onChange={cambia && (() => cambia(v.valore))} />
        <span>{v.testo}</span>
      </label>
    ))}
  </div>
);

export const Campo = ({ etichetta, aiuto, largo, children }: { etichetta: string; aiuto?: string; largo?: boolean; children: ReactNode }) => (
  <label className={largo ? "f largo" : "f"}>
    <span>{etichetta}</span>
    {children}
    {aiuto && <small>{aiuto}</small>}
  </label>
);

export const Scelta = ({ voci, ...resto }: { voci: readonly (string | { valore: string | number; testo: string })[] } & React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select className="in" {...resto}>
    {voci.map((v) => {
      const { valore, testo } = typeof v === "string" ? { valore: v, testo: v } : v;
      return (
        <option key={valore} value={valore}>
          {testo}
        </option>
      );
    })}
  </select>
);

export const Schede = ({ base, attiva, voci }: { base: string; attiva: string; voci: [id: string, testo: string][] }) => (
  <nav className="tabs" aria-label="Schede">
    {voci.map(([id, testo]) => (
      <Link key={id} href={`${base}?tab=${id}`} className={id === attiva ? "on" : ""} aria-current={id === attiva ? "page" : undefined}>
        {testo}
      </Link>
    ))}
  </nav>
);

export const Kpi = ({ etichetta, valore, sotto, icona, colore }: { etichetta: string; valore: ReactNode; sotto?: string; icona: NomeIcona; colore: Colore }) => (
  <div className="card">
    <div className="kc2">
      <div className="kic" style={{ background: `var(--${colore})`, color: `var(--${colore}k)` }}>
        <Icona nome={icona} />
      </div>
      <div>
        <div className="lab">{etichetta}</div>
        <div className="kpi">{valore}</div>
        {sotto && <div className="small mut">{sotto}</div>}
      </div>
    </div>
  </div>
);

export const Cronologia = ({ voci, vuoto }: { voci: { id: number; testo: string; autore: string; creatoIl: Date }[]; vuoto?: string }) => (
  <div className="tl small">
    {voci.length === 0 && <div className="mut">{vuoto ?? "Nessun evento registrato."}</div>}
    {voci.map((v) => (
      <div key={v.id}>
        {v.testo}
        <small>
          {istante(v.creatoIl)} · {v.autore}
        </small>
      </div>
    ))}
  </div>
);

/** Intestazioni e corpo di una tabella che sul telefono diventa un elenco. */
export const Tabella = ({ colonne, children }: { colonne: (string | { testo: string; n: true })[]; children: ReactNode }) => (
  <div className="card p0 scorri">
    <table className="stack">
      <thead>
        <tr>
          {colonne.map((c, i) => (
            <th key={i} className={typeof c === "string" ? undefined : "n"}>
              {typeof c === "string" ? c : c.testo}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
  </div>
);
