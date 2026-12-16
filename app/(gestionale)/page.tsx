import { and, asc, count, eq, isNull, lte, ne } from "drizzle-orm";
import Link from "next/link";
import { Arte } from "@/components/arte";
import { Kpi, Tag } from "@/components/ui";
import { db } from "@/db";
import { articoli, bustePaga, clienti, eventi, ordini, permessi, preventivi, richiesteCliente, richiesteEliminazione, richiesteModifica, trattative } from "@/db/schema";
import { statoCliente } from "@/lib/cliente";
import { type Colore, NOME_RUOLO, type Ruolo } from "@/lib/dominio";
import { giorno, oggi, periodo } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";

type Attivita = { colore: Colore; testo: string; href: string };

export default async function Panoramica() {
  const io = await richiediPersona();
  const conn = db();
  const ha = (...ruoli: Ruolo[]) => ruoli.includes(io.ruolo);

  const [[{ tutti }], daApprovare, modifiche, aperti, sottoScorta, inAttesa, buste, proposte, diOggi, anagrafiche, disattivazioni, eliminazioni] = await Promise.all([
    conn.select({ tutti: count() }).from(preventivi).where(isNull(preventivi.archiviatoIl)),
    conn.query.preventivi.findMany({ where: and(eq(preventivi.stato, "In approvazione CEO"), isNull(preventivi.archiviatoIl)), with: { cliente: true } }),
    conn.query.richiesteModifica.findMany({ where: eq(richiesteModifica.stato, "In attesa CEO"), with: { ordine: true, richiedente: true } }),
    conn.query.ordini.findMany({ where: ne(ordini.stato, "Pronto / Spedito"), with: { cliente: true }, orderBy: asc(ordini.creatoIl) }),
    conn.select().from(articoli).where(and(ne(articoli.tipo, "Servizio"), eq(articoli.attivo, true), lte(articoli.qty, articoli.soglia))),
    conn.query.permessi.findMany({ where: eq(permessi.stato, "In attesa"), with: { persona: true } }),
    conn.select({ id: bustePaga.id }).from(bustePaga).where(and(eq(bustePaga.staffId, io.id), isNull(bustePaga.lettaIl))),
    conn.query.trattative.findMany({ where: and(eq(trattative.fase, "preventivo"), isNull(trattative.archiviatoIl)), with: { cliente: true } }),
    conn.select().from(eventi).where(and(eq(eventi.data, oggi()), isNull(eventi.archiviatoIl))).orderBy(eventi.ora),
    // #64: clienti da completare, per Amministrazione e CEO
    ha("ceo", "amm") ? conn.select().from(clienti).where(isNull(clienti.archiviatoIl)) : [],
    ha("ceo") ? conn.query.richiesteCliente.findMany({ where: eq(richiesteCliente.stato, "In attesa CEO"), with: { cliente: true, richiedente: true } }) : [],
    ha("ceo") ? conn.query.richiesteEliminazione.findMany({ where: eq(richiesteEliminazione.stato, "In attesa CEO"), with: { richiedente: true } }) : [],
  ]);
  const daCompletare = anagrafiche.filter((c) => statoCliente(c) === "Da completare").length;
  const daPreparare = aperti.filter((o) => o.stato === "Da preparare");

  const attivita: Attivita[] = [];
  if (ha("ceo")) {
    for (const p of daApprovare) attivita.push({ colore: "amb", testo: `Preventivo ${p.codice} (${p.cliente.nome}) in attesa di autorizzazione sconto`, href: "/approvazioni" });
    for (const m of modifiche) attivita.push({ colore: "vio", testo: `Richiesta modifica preventivo da ${m.richiedente.nome} su ${m.ordine.codice}`, href: "/approvazioni" });
    for (const r of disattivazioni) attivita.push({ colore: r.tipo === "Disattivazione" ? "red" : "grn", testo: `Richiesta di ${r.tipo.toLowerCase()} del cliente ${r.cliente.nome} da ${r.richiedente.nome}`, href: "/approvazioni" });
    for (const r of eliminazioni) attivita.push({ colore: "red", testo: `${r.richiedente.nome} chiede di eliminare: ${r.nome}`, href: "/approvazioni" });
  }
  if (ha("ceo", "amm") && daCompletare) {
    attivita.push({ colore: "amb", testo: daCompletare === 1 ? "1 cliente da completare con i dati obbligatori" : `${daCompletare} clienti da completare con i dati obbligatori`, href: "/clienti?tab=da-completare" });
  }
  if (ha("ceo", "comm")) for (const t of proposte) attivita.push({ colore: "blu", testo: `Trattativa aperta: ${t.cliente.nome} (${t.titolo})`, href: "/trattative" });
  if (ha("ceo", "mag")) {
    for (const o of daPreparare) attivita.push({ colore: "amb", testo: `Ordine ${o.codice} (${o.cliente.nome}) da preparare e assegnare a un tecnico`, href: `/ordini/${o.codice}` });
    for (const a of sottoScorta) attivita.push({ colore: "red", testo: `Scorta bassa in magazzino: ${a.nome} (${a.qty} pz)`, href: "/inventario" });
  }
  if (ha("tec")) for (const o of aperti.filter((o) => o.tecnicoId === io.id)) attivita.push({ colore: "vio", testo: `Ordine assegnato a te: ${o.codice} · ${o.titolo} (${o.stato})`, href: `/ordini/${o.codice}` });
  if (ha("ceo", "amm")) for (const p of inAttesa) attivita.push({ colore: "amb", testo: `Richiesta permesso da approvare: ${p.persona.nome} (${p.tipo}, ${periodo(p.dal, p.al)})`, href: "/hr" });
  if (buste.length) attivita.push({ colore: "grn", testo: buste.length === 1 ? "Hai una nuova busta paga da visualizzare" : `Hai ${buste.length} nuove buste paga da visualizzare`, href: "/spazio?tab=buste" });

  return (
    <>
      <div className="hero">
        <div className="art">
          <Arte />
        </div>
        <div style={{ flex: 1, minWidth: 220, position: "relative" }}>
          <h1>Buongiorno, {io.nome}</h1>
          <p>
            {NOME_RUOLO[io.ruolo]} · {giorno(oggi())} · {attivita.length ? `${attivita.length} attività in evidenza` : "tutto aggiornato"}
          </p>
        </div>
      </div>

      <div className="grid g4" style={{ marginBottom: 14 }}>
        <Kpi etichetta="Preventivi attivi" valore={tutti} sotto={`${daApprovare.length} in attesa CEO`} icona="preventivi" colore="amb" />
        <Kpi etichetta="Ordini in officina" valore={aperti.length} sotto={`${daPreparare.length} da assegnare`} icona="ordini" colore="blu" />
        <Kpi etichetta="Articoli sotto scorta" valore={sottoScorta.length} sotto="Controllo soglia minima" icona="inventario" colore={sottoScorta.length ? "red" : "grn"} />
        <Kpi etichetta="Richieste permessi" valore={inAttesa.length} sotto="In attesa Amministrazione" icona="hr" colore="vio" />
      </div>

      <div className="grid side2">
        <div className="card">
          <h2>Cosa richiede la tua attenzione</h2>
          {attivita.length === 0 && <div className="empty">Nessuna attività urgente per il tuo ruolo.</div>}
          {attivita.map((a, i) => (
            <div key={i} className={`alert a-${a.colore}`} style={{ marginBottom: 8 }}>
              <span style={{ flex: 1 }}>{a.testo}</span>
              <Link className="btn sm" href={a.href}>
                Apri
              </Link>
            </div>
          ))}
        </div>
        <div className="grid" style={{ alignContent: "start" }}>
          <div className="card">
            <h2>Oggi in calendario</h2>
            {diOggi.length === 0 && <div className="small mut">Nessun evento oggi.</div>}
            {diOggi.map((e) => (
              <div key={e.id} className="chk small">
                <b>{e.ora.slice(0, 5)}</b>
                <span style={{ flex: 1 }}>{e.titolo}</span>
                <Tag colore={e.tipo === "Consegna" ? "amb" : "blu"}>{e.tipo}</Tag>
              </div>
            ))}
            <Link className="btn sm" style={{ marginTop: 8 }} href="/calendario">
              Apri calendario condiviso
            </Link>
          </div>
          <div className="card">
            <h2>Accesso rapido dipendente</h2>
            <p className="small mut" style={{ marginTop: 0 }}>
              Profilo, comunicazioni aziendali, buste paga e richiesta ferie/permessi.
            </p>
            <Link className="btn sm pri" href="/spazio">
              Vai a Il mio spazio
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
