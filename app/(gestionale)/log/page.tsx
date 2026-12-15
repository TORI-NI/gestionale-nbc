import { and, count, desc, eq, gte, ilike, lt, or } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { SalvataggiFermati } from "@/components/salvataggi-fermati";
import { Tabella, Testata } from "@/components/ui";
import { db } from "@/db";
import { logAttivita, staff } from "@/db/schema";
import { NOME_RUOLO, type Ruolo } from "@/lib/dominio";
import { istante } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";

export const metadata: Metadata = { title: "Log attività" };
type Filtri = { q?: string; persona?: string; da?: string; a?: string; pagina?: string };

const formatoRoma = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function dataValida(v?: string) {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(v + "T00:00:00.000Z");
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? undefined : v;
}

/** Converte la mezzanotte italiana in UTC, rispettando anche i cambi dell'ora legale. */
function inizioGiornoRoma(iso: string) {
  const [anno, mese, giorno] = iso.split("-").map(Number);
  const obiettivo = Date.UTC(anno, mese - 1, giorno);
  let utc = obiettivo;
  for (let i = 0; i < 2; i++) {
    const parti = Object.fromEntries(formatoRoma.formatToParts(new Date(utc)).map((p) => [p.type, p.value]));
    const localeComeUtc = Date.UTC(
      Number(parti.year), Number(parti.month) - 1, Number(parti.day),
      Number(parti.hour), Number(parti.minute), Number(parti.second),
    );
    utc += obiettivo - localeComeUtc;
  }
  return new Date(utc);
}

function giornoSuccessivo(iso: string) {
  const [anno, mese, giorno] = iso.split("-").map(Number);
  return new Date(Date.UTC(anno, mese - 1, giorno + 1)).toISOString().slice(0, 10);
}

export default async function LogAttivita({ searchParams }: { searchParams: Promise<Filtri> }) {
  const io = await richiediPersona("/log");
  const p = await searchParams;
  const q = (p.q ?? "").trim().slice(0, 100);
  const da = dataValida(p.da);
  const a = dataValida(p.a);
  const personaNumero = /^\\d+$/.test(p.persona ?? "") ? Number(p.persona) : undefined;
  const personaId = personaNumero && Number.isSafeInteger(personaNumero) && personaNumero <= 2_147_483_647 ? personaNumero : undefined;
  const paginaRichiesta = /^\d+$/.test(p.pagina ?? "") ? Number(p.pagina) : 1;
  const fine = a ? inizioGiornoRoma(giornoSuccessivo(a)) : undefined;
  const filtro = and(
    q ? or(ilike(logAttivita.azione, "%" + q + "%"), ilike(logAttivita.nome, "%" + q + "%")) : undefined,
    personaId ? eq(logAttivita.staffId, personaId) : undefined,
    da ? gte(logAttivita.creatoIl, inizioGiornoRoma(da)) : undefined,
    fine ? lt(logAttivita.creatoIl, fine) : undefined,
  );
  const conn = db();
  const [conteggio, persone] = await Promise.all([
    conn.select({ totale: count() }).from(logAttivita).where(filtro),
    conn.select({ id: staff.id, nome: staff.nome }).from(staff).orderBy(staff.nome),
  ]);
  const totale = conteggio[0]?.totale ?? 0;
  const perPagina = 50;
  const pagine = Math.max(1, Math.ceil(totale / perPagina));
  const pagina = Math.min(Math.max(1, paginaRichiesta), pagine);
  const righe = await conn.select().from(logAttivita).where(filtro)
    .orderBy(desc(logAttivita.creatoIl), desc(logAttivita.id))
    .limit(perPagina).offset((pagina - 1) * perPagina);
  const parametri = new URLSearchParams();
  if (q) parametri.set("q", q);
  if (personaId) parametri.set("persona", String(personaId));
  if (p.da) parametri.set("da", p.da);
  if (p.a) parametri.set("a", p.a);
  const paginaUrl = (n: number) => {
    const next = new URLSearchParams(parametri);
    next.set("pagina", String(n));
    return "/log?" + next.toString();
  };

  return (
    <>
      <Testata briciole="Amministrazione & HR" titolo="Log attività" sotto="Registro delle modifiche effettuate nel gestionale" />
      <SalvataggiFermati io={io} />
      <form method="get" className="card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginBottom: 16 }}>
        <label className="f"><span>Ricerca</span><input className="in" name="q" defaultValue={q} placeholder="Azione o dipendente" /></label>
        <label className="f"><span>Dipendente</span><select className="in" name="persona" defaultValue={personaId ? String(personaId) : ""}><option value="">Tutti</option>{persone.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
        <label className="f"><span>Dal</span><input className="in" type="date" name="da" defaultValue={p.da ?? ""} /></label>
        <label className="f"><span>Al</span><input className="in" type="date" name="a" defaultValue={p.a ?? ""} /></label>
        <div className="row" style={{ alignItems: "end", gap: 8 }}><button className="btn pri" type="submit">Filtra</button><Link className="btn" href="/log">Azzera</Link></div>
      </form>
      <div className="row" style={{ marginBottom: 10 }}><span className="small mut">{totale} attività registrate</span><span className="sp" /><span className="small mut">Pagina {pagina} di {pagine}</span></div>
      <Tabella colonne={["Data e ora", "Dipendente", "Ruolo", "Attività"]}>
        {righe.map((r) => <tr key={r.id}><td className="small">{istante(r.creatoIl)}</td><td><b>{r.nome}</b></td><td className="small">{NOME_RUOLO[r.ruolo as Ruolo]}</td><td>{r.azione}</td></tr>)}
        {righe.length === 0 && <tr><td colSpan={4} className="mut">Nessuna attività trovata con questi filtri.</td></tr>}
      </Tabella>
      <div className="row" style={{ justifyContent: "space-between", marginTop: 14 }}>{pagina > 1 ? <Link className="btn" href={paginaUrl(pagina - 1)}>← Precedenti</Link> : <span />}{pagina < pagine ? <Link className="btn" href={paginaUrl(pagina + 1)}>Successive →</Link> : <span />}</div>
      <p className="small mut" style={{ marginTop: 12 }}>Il registro raccoglie le operazioni completate dopo l’attivazione. Le modifiche precedenti non sono ricostruibili.</p>
    </>
  );
}
