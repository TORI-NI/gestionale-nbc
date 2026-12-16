import { and, count, desc, eq, gte, ilike, isNotNull, isNull, lt, or } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { testoEliminazione } from "@/components/archivio";
import { TabellaLog } from "@/components/log";
import { SalvataggiFermati } from "@/components/salvataggi-fermati";
import { Schede, Testata } from "@/components/ui";
import { db } from "@/db";
import { logAttivita, staff } from "@/db/schema";
import { NOME_RUOLO, type Ruolo } from "@/lib/dominio";
import { istante } from "@/lib/formato";
import { dataValida, giornoSuccessivo, inizioGiornoRoma } from "@/lib/giorni-roma";
import { decideEliminazioni } from "@/lib/permessi-archivio";
import { richiediPersona } from "@/lib/sessione";
import { eliminazioniAperte } from "@/server/eliminazioni";
import { RegistroAccessi } from "./accessi";

export const metadata: Metadata = { title: "Log attività" };
type Filtri = { tab?: string; q?: string; persona?: string; esito?: string; da?: string; a?: string; pagina?: string };

const SCHEDE: [string, string][] = [
  ["attivita", "Attività"],
  ["archiviate", "Archiviate"],
  ["accessi", "Registro accessi"],
];

export default async function LogAttivita({ searchParams }: { searchParams: Promise<Filtri> }) {
  const io = await richiediPersona("/log");
  const p = await searchParams;
  if (p.tab === "accessi") {
    return (
      <>
        <Testata briciole="Amministrazione & HR" titolo="Registro accessi" sotto="Entrate, uscite, password sbagliate, blocchi e sblocchi degli account" />
        <Schede base="/log" attiva="accessi" voci={SCHEDE} />
        <RegistroAccessi filtri={p} />
      </>
    );
  }
  const archiviate = p.tab === "archiviate";
  const q = (p.q ?? "").trim().slice(0, 100);
  const da = dataValida(p.da);
  const a = dataValida(p.a);
  const personaNumero = /^\d+$/.test(p.persona ?? "") ? Number(p.persona) : undefined;
  const personaId = personaNumero && Number.isSafeInteger(personaNumero) && personaNumero <= 2_147_483_647 ? personaNumero : undefined;
  const paginaRichiesta = /^\d+$/.test(p.pagina ?? "") ? Number(p.pagina) : 1;
  const fine = a ? inizioGiornoRoma(giornoSuccessivo(a)) : undefined;
  const filtro = and(
    archiviate ? isNotNull(logAttivita.archiviatoIl) : isNull(logAttivita.archiviatoIl),
    q ? or(ilike(logAttivita.azione, "%" + q + "%"), ilike(logAttivita.nome, "%" + q + "%")) : undefined,
    personaId ? eq(logAttivita.staffId, personaId) : undefined,
    da ? gte(logAttivita.creatoIl, inizioGiornoRoma(da)) : undefined,
    fine ? lt(logAttivita.creatoIl, fine) : undefined,
  );
  const conn = db();
  const [conteggio, persone, eliminazioni] = await Promise.all([
    conn.select({ totale: count() }).from(logAttivita).where(filtro),
    conn.select({ id: staff.id, nome: staff.nome }).from(staff).orderBy(staff.nome),
    eliminazioniAperte("Log"),
  ]);
  const totale = conteggio[0]?.totale ?? 0;
  const perPagina = 50;
  const pagine = Math.max(1, Math.ceil(totale / perPagina));
  const pagina = Math.min(Math.max(1, paginaRichiesta), pagine);
  const righe = await conn.select().from(logAttivita).where(filtro)
    .orderBy(desc(logAttivita.creatoIl), desc(logAttivita.id))
    .limit(perPagina).offset((pagina - 1) * perPagina);
  const parametri = new URLSearchParams();
  if (archiviate) parametri.set("tab", "archiviate");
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
      {!archiviate && <SalvataggiFermati io={io} />}
      <Schede base="/log" attiva={archiviate ? "archiviate" : "attivita"} voci={SCHEDE} />
      <form method="get" className="card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", gap: 12, marginBottom: 16 }}>
        {archiviate && <input type="hidden" name="tab" value="archiviate" />}
        <label className="f"><span>Ricerca</span><input className="in" name="q" defaultValue={q} placeholder="Azione o dipendente" /></label>
        <label className="f"><span>Dipendente</span><select className="in" name="persona" defaultValue={personaId ? String(personaId) : ""}><option value="">Tutti</option>{persone.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
        <label className="f"><span>Dal</span><input className="in" type="date" name="da" defaultValue={p.da ?? ""} /></label>
        <label className="f"><span>Al</span><input className="in" type="date" name="a" defaultValue={p.a ?? ""} /></label>
        <div className="row" style={{ alignItems: "end", gap: 8 }}><button className="btn pri" type="submit">Filtra</button><Link className="btn" href={archiviate ? "/log?tab=archiviate" : "/log"}>Azzera</Link></div>
      </form>
      <div className="row" style={{ marginBottom: 10 }}><span className="small mut">{totale} attività {archiviate ? "in archivio" : "registrate"}</span><span className="sp" /><span className="small mut">Pagina {pagina} di {pagine}</span></div>
      <TabellaLog
        archiviate={archiviate}
        decide={decideEliminazioni(io.ruolo)}
        righe={righe.map((r) => {
          const eliminazione = eliminazioni.get(String(r.id));
          const archiviatore = persone.find((x) => x.id === r.archiviatoDaId)?.nome;
          return {
            id: r.id,
            quando: istante(r.creatoIl),
            nome: r.nome,
            ruolo: NOME_RUOLO[r.ruolo as Ruolo],
            azione: r.azione,
            eliminazione: eliminazione && testoEliminazione(eliminazione),
            archiviazione: r.archiviatoIl ? `${r.motivoArchivio || "Motivo non indicato"} · ${istante(r.archiviatoIl)}${archiviatore ? ` · ${archiviatore}` : ""}` : undefined,
          };
        })}
      />
      <div className="row" style={{ justifyContent: "space-between", marginTop: 14 }}>{pagina > 1 ? <Link className="btn" href={paginaUrl(pagina - 1)}>← Precedenti</Link> : <span />}{pagina < pagine ? <Link className="btn" href={paginaUrl(pagina + 1)}>Successive →</Link> : <span />}</div>
      <p className="small mut" style={{ marginTop: 12 }}>Il registro raccoglie le operazioni completate dopo l’attivazione. Le modifiche precedenti non sono ricostruibili.</p>
    </>
  );
}
