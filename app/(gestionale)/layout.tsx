import { and, count, desc, eq, inArray, isNotNull, isNull, ne, notExists } from "drizzle-orm";
import Link from "next/link";
import { AggiornamentoAutomatico } from "@/components/aggiornamento";
import { BottoneTema, Campanella, MenuLaterale, MenuTelefono, Ricerca, type VoceMenu } from "@/components/barra";
import type { NomeIcona } from "@/components/icona";
import { ControlloInattivita } from "@/components/inattivita";
import { VisitaGuidata } from "@/components/visita";
import { Avatar } from "@/components/ui";
import { db } from "@/db";
import { blocchiAccesso, bustePaga, comunicazioni, comunicazioniLetture, modificheFiscali, notifiche, ordini, permessi, preventivi, richiesteAcquisto, richiesteEliminazione, richiesteModifica, richiesteProroga } from "@/db/schema";
import { NOME_RUOLO, type StatoAcquisto, puoVedere } from "@/lib/dominio";
import { istante } from "@/lib/formato";
import { passiVisita } from "@/lib/visita";
import { type Persona, richiediPersona } from "@/lib/sessione";
import { esci } from "@/server/accesso";
import { concludiEliminazioni } from "@/server/eliminazioni";
import { controllaScadenze } from "@/server/scadenze";

const MENU: [href: string, nome: string, icona: NomeIcona, sezione: string][] = [
  ["/", "Panoramica", "dash", ""],
  ["/approvazioni", "Validazioni CEO", "approvazioni", ""],
  ["/clienti", "Clienti", "clienti", "Commerciale"],
  ["/trattative", "Trattative", "trattative", "Commerciale"],
  ["/preventivi", "Preventivi", "preventivi", "Commerciale"],
  ["/analisi", "Analisi vendite", "euro", "Commerciale"],
  ["/calendario", "Calendario condiviso", "calendario", "Commerciale"],
  ["/ordini", "Ordini & Assemblaggio", "ordini", "Operativo & Officina"],
  ["/inventario", "Inventario & DDT", "inventario", "Operativo & Officina"],
  ["/hr", "HR, Buste paga & Permessi", "hr", "Amministrazione & HR"],
  ["/commercialista", "Commercialista esterno", "commercialista", "Amministrazione & HR"],
  ["/spazio", "Il mio spazio", "spazio", "Area Personale"],
  ["/log", "Log attività", "log", "Amministrazione & HR"],
];

/** Numeri accanto alle voci del menu: cose che aspettano questa persona. */
async function conteggi(io: Persona): Promise<Record<string, number>> {
  const conn = db();
  const n = (q: Promise<{ n: number }[]>) => q.then(([r]) => r.n);
  const perRuolo = {
    ceo: async () => {
      const [p, m, pr, f, el] = await Promise.all([
        n(conn.select({ n: count() }).from(preventivi).where(and(eq(preventivi.stato, "In approvazione CEO"), isNull(preventivi.archiviatoIl)))),
        n(conn.select({ n: count() }).from(richiesteModifica).where(eq(richiesteModifica.stato, "In attesa CEO"))),
        // #61: proroghe delle scadenze e cambi di dati fiscali
        n(conn.select({ n: count() }).from(richiesteProroga).where(eq(richiesteProroga.stato, "In attesa CEO"))),
        n(conn.select({ n: count() }).from(modificheFiscali).where(eq(modificheFiscali.stato, "In attesa CEO"))),
        n(conn.select({ n: count() }).from(richiesteEliminazione).where(eq(richiesteEliminazione.stato, "In attesa CEO"))),
      ]);
      return { "/approvazioni": p + m + pr + f + el, "/hr": (await permessiInAttesa()) + (await sblocchiRichiesti()), "/inventario": await acquisti(["In attesa"]) };
    },
    comm: async () => ({}),
    mag: async () => ({
      "/ordini": await n(conn.select({ n: count() }).from(ordini).where(eq(ordini.stato, "Da preparare"))),
      "/inventario": await acquisti(["Approvata", "Ordinata"]),
    }),
    tec: async () => ({ "/ordini": await n(conn.select({ n: count() }).from(ordini).where(and(eq(ordini.tecnicoId, io.id), ne(ordini.stato, "Pronto / Spedito")))) }),
    amm: async () => ({ "/hr": (await permessiInAttesa()) + (await sblocchiRichiesti()), "/inventario": await acquisti(["In attesa"]) }),
  } satisfies Record<Persona["ruolo"], () => Promise<Record<string, number>>>;
  const permessiInAttesa = () => n(conn.select({ n: count() }).from(permessi).where(eq(permessi.stato, "In attesa")));
  // account bloccati che hanno chiesto lo sblocco (#63)
  const sblocchiRichiesti = () =>
    n(conn.select({ n: count() }).from(blocchiAccesso).where(and(eq(blocchiAccesso.bloccatoPermanente, true), isNotNull(blocchiAccesso.sbloccoRichiestoIl))));
  // richieste di acquisto che aspettano qualcosa da questo ruolo
  const acquisti = (stati: StatoAcquisto[]) => n(conn.select({ n: count() }).from(richiesteAcquisto).where(inArray(richiesteAcquisto.stato, stati)));

  const [miei, buste, com] = await Promise.all([
    perRuolo[io.ruolo](),
    n(conn.select({ n: count() }).from(bustePaga).where(and(eq(bustePaga.staffId, io.id), isNull(bustePaga.lettaIl)))),
    n(
      conn
        .select({ n: count() })
        .from(comunicazioni)
        .where(
          notExists(
            conn
              .select()
              .from(comunicazioniLetture)
              .where(and(eq(comunicazioniLetture.comunicazioneId, comunicazioni.id), eq(comunicazioniLetture.staffId, io.id))),
          ),
        ),
    ),
  ]);
  return { ...miei, "/spazio": buste + com };
}

export default async function Layout({ children }: { children: React.ReactNode }) {
  const io = await richiediPersona();
  // #37: prima di leggere la campanella, genera gli alert di scadenza dei preventivi di questa persona
  await controllaScadenze(io).catch((errore) => console.error("controllaScadenze non riuscito", { persona: io.id, errore }));
  await concludiEliminazioni().catch((errore) => console.error("concludiEliminazioni non riuscito", { errore }));
  const [numeri, avvisi] = await Promise.all([
    conteggi(io),
    db().select().from(notifiche).where(eq(notifiche.staffId, io.id)).orderBy(desc(notifiche.creatoIl), desc(notifiche.id)).limit(20),
  ]);
  const voci: VoceMenu[] = MENU.filter(([href]) => puoVedere(io.ruolo, href)).map(([href, nome, icona, sezione]) => ({ href, nome, icona, sezione, conta: numeri[href] ?? 0 }));

  return (
    <>
      <div className="app">
        <nav className="side" aria-label="Menu principale">
          <Link className="logo" href="/">
            <i>GT</i>
            <div>
              GestionaleToriniDemo<small>Setup &amp; Hardware</small>
            </div>
          </Link>
          <MenuLaterale voci={voci} />
          <div className="foot">
            <div className="row" style={{ gap: 8, flexWrap: "nowrap" }}>
              <Avatar persona={io} />
              <div style={{ overflow: "hidden" }}>
                <div style={{ fontWeight: 700, color: "#fff" }}>{io.nome}</div>
                <div style={{ fontSize: 11, color: "#9ab3d1" }}>{NOME_RUOLO[io.ruolo]}</div>
              </div>
            </div>
          </div>
        </nav>
        <div>
          <header className="top">
            <Ricerca />
            <div className="sp" />
            <VisitaGuidata personaId={io.id} passi={passiVisita(io.ruolo).filter((p) => !p.href || puoVedere(io.ruolo, p.href))} />
            <BottoneTema />
            <Campanella notifiche={avvisi.map((a) => ({ id: a.id, testo: a.testo, href: a.href, quando: istante(a.creatoIl), nuova: !a.lettaIl }))} />
            <form action={esci}>
              <button type="submit" className="btn">
                Esci
              </button>
            </form>
          </header>
          <main className="main">{children}</main>
        </div>
      </div>
      <MenuTelefono voci={voci} />
      <AggiornamentoAutomatico />
      <ControlloInattivita />
    </>
  );
}
