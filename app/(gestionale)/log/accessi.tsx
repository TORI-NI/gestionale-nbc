import { and, count, desc, eq, gte, ilike, lt } from "drizzle-orm";
import Link from "next/link";
import { Tabella, Tag } from "@/components/ui";
import { db } from "@/db";
import { registroAccessi } from "@/db/schema";
import { ESITI_ACCESSO, type EsitoAccesso } from "@/lib/accessi";
import { istante } from "@/lib/formato";
import { dataValida, giornoSuccessivo, inizioGiornoRoma } from "@/lib/giorni-roma";

type Filtri = { q?: string; esito?: string; da?: string; a?: string; pagina?: string };

const COLORE: Partial<Record<EsitoAccesso, "grn" | "amb" | "red" | "blu">> = {
  Accesso: "grn",
  "Password errata": "amb",
  "Rifiutato: account bloccato": "amb",
  "Blocco temporaneo": "red",
  "Blocco permanente": "red",
  "Richiesta sblocco": "blu",
  Sblocco: "grn",
};

const PER_PAGINA = 50;

/** Registro accessi (#63): consultabile da CEO e Amministrazione, come il log attività. */
export async function RegistroAccessi({ filtri: p }: { filtri: Filtri }) {
  const q = (p.q ?? "").trim().slice(0, 100);
  const esito = ESITI_ACCESSO.find((e) => e === p.esito);
  const da = dataValida(p.da);
  const a = dataValida(p.a);
  const filtro = and(
    q ? ilike(registroAccessi.email, `%${q.replace(/[\\%_]/g, "\\$&")}%`) : undefined,
    esito ? eq(registroAccessi.esito, esito) : undefined,
    da ? gte(registroAccessi.creatoIl, inizioGiornoRoma(da)) : undefined,
    a ? lt(registroAccessi.creatoIl, inizioGiornoRoma(giornoSuccessivo(a))) : undefined,
  );
  const conn = db();
  const [{ totale }] = await conn.select({ totale: count() }).from(registroAccessi).where(filtro);
  const pagine = Math.max(1, Math.ceil(totale / PER_PAGINA));
  const richiesta = /^\d+$/.test(p.pagina ?? "") ? Number(p.pagina) : 1;
  const pagina = Math.min(Math.max(1, richiesta), pagine);
  const righe = await conn.query.registroAccessi.findMany({
    where: filtro,
    with: { persona: { columns: { nome: true } } },
    orderBy: [desc(registroAccessi.creatoIl), desc(registroAccessi.id)],
    limit: PER_PAGINA,
    offset: (pagina - 1) * PER_PAGINA,
  });
  const url = (n: number) => {
    const u = new URLSearchParams({ tab: "accessi", pagina: String(n) });
    if (q) u.set("q", q);
    if (esito) u.set("esito", esito);
    if (da) u.set("da", da);
    if (a) u.set("a", a);
    return "/log?" + u.toString();
  };

  return (
    <>
      <form method="get" className="card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginBottom: 16 }}>
        <input type="hidden" name="tab" value="accessi" />
        <label className="f">
          <span>Email</span>
          <input className="in" name="q" defaultValue={q} placeholder="Parte dell'indirizzo" />
        </label>
        <label className="f">
          <span>Esito</span>
          <select className="in" name="esito" defaultValue={esito ?? ""}>
            <option value="">Tutti</option>
            {ESITI_ACCESSO.map((e) => (
              <option key={e} value={e}>
                {e}
              </option>
            ))}
          </select>
        </label>
        <label className="f">
          <span>Dal</span>
          <input className="in" type="date" name="da" defaultValue={da ?? ""} />
        </label>
        <label className="f">
          <span>Al</span>
          <input className="in" type="date" name="a" defaultValue={a ?? ""} />
        </label>
        <div className="row" style={{ alignItems: "end", gap: 8 }}>
          <button className="btn pri" type="submit">
            Filtra
          </button>
          <Link className="btn" href="/log?tab=accessi">
            Azzera
          </Link>
        </div>
      </form>
      <div className="row" style={{ marginBottom: 10 }}>
        <span className="small mut">{totale} eventi registrati</span>
        <span className="sp" />
        <span className="small mut">
          Pagina {pagina} di {pagine}
        </span>
      </div>
      <Tabella colonne={["Data e ora", "Email", "Dipendente", "Esito", "Dettagli", "Indirizzo IP"]}>
        {righe.map((r) => (
          <tr key={r.id}>
            <td className="small">{istante(r.creatoIl)}</td>
            <td className="small">{r.email}</td>
            <td>{r.persona ? <b>{r.persona.nome}</b> : <span className="mut small">Non nel personale</span>}</td>
            <td>{COLORE[r.esito] ? <Tag colore={COLORE[r.esito]!}>{r.esito}</Tag> : r.esito}</td>
            <td className="small">{r.nota}</td>
            <td className="small mut">{r.ip || "—"}</td>
          </tr>
        ))}
        {righe.length === 0 && (
          <tr>
            <td colSpan={6} className="mut">
              Nessun accesso trovato con questi filtri.
            </td>
          </tr>
        )}
      </Tabella>
      <div className="row" style={{ justifyContent: "space-between", marginTop: 14 }}>
        {pagina > 1 ? (
          <Link className="btn" href={url(pagina - 1)}>
            ← Precedenti
          </Link>
        ) : (
          <span />
        )}
        {pagina < pagine ? (
          <Link className="btn" href={url(pagina + 1)}>
            Successive →
          </Link>
        ) : (
          <span />
        )}
      </div>
      <p className="small mut" style={{ marginTop: 12 }}>
        Il registro non contiene mai password. Raccoglie gli accessi da quando è stato attivato.
      </p>
    </>
  );
}
