import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type CampoFiltro, Filtri } from "@/components/filtri";
import { Link } from "@/components/link";
import { Trasferisci } from "@/components/trasferisci";
import { Kpi, Paginatore, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { CATEGORIE_MAGAZZINO, MAGAZZINI, RUOLI_ACQUISTO, type Ruolo } from "@/lib/dominio";
import { euro } from "@/lib/formato";
import { statoMagazzino } from "@/lib/magazzini";
import { quanti, testoFiltro } from "@/lib/pagine";
import { richiediPersona } from "@/lib/sessione";
import { STATI_INVENTARIO, inventarioMagazzino } from "@/server/elenchi";
import { fabbisogno, riepilogoMagazzino } from "@/server/magazzino";

export const metadata: Metadata = { title: "Magazzino" };

const ARTICOLI = ["articolo", "articoli"] as const;
const FILTRI: CampoFiltro[] = [
  { tipo: "cerca", nome: "q", etichetta: "Cerca per codice, nome o codice a barre" },
  { tipo: "scelta", nome: "cat", etichetta: "Categoria", voci: [{ valore: "", testo: "Tutte le categorie" }, ...CATEGORIE_MAGAZZINO.map((c) => ({ valore: c, testo: c }))] },
  { tipo: "scelta", nome: "stato", etichetta: "Quali articoli", voci: STATI_INVENTARIO },
];

/** Inventario completo di un magazzino (#76): si apre dai riquadri della scheda «Magazzini». */
export default async function Magazzino({ params, searchParams }: { params: Promise<{ codice: string }>; searchParams: Promise<{ q?: string; cat?: string; stato?: string; pagina?: string }> }) {
  const io = await richiediPersona("/inventario");
  const { codice } = await params;
  const m = MAGAZZINI.find((x) => x.codice === codice);
  if (!m) notFound();
  const p = await searchParams;
  const valori = {
    q: testoFiltro(p.q),
    cat: CATEGORIE_MAGAZZINO.find((c) => c === p.cat) ?? ("" as const),
    stato: STATI_INVENTARIO.find((s) => s.valore === p.stato)?.valore ?? ("" as const),
  };
  const servono = (await fabbisogno(db())).get(m.codice)!;
  const [r, elenco] = await Promise.all([riepilogoMagazzino(db(), m.codice, servono), inventarioMagazzino(m.codice, servono, valori, p.pagina)]);
  const modifica = (RUOLI_ACQUISTO.richiedi as readonly Ruolo[]).includes(io.ruolo);
  const base = `/inventario/magazzini/${m.codice}`;
  return (
    <>
      <Testata sezione="/inventario" briciole={[["Magazzini", "/inventario?tab=magazzini"], [m.nome]]} titolo={m.nome} indietro="/inventario?tab=magazzini" sotto={m.indirizzo} />
      <div className="grid g4" style={{ marginBottom: 16 }}>
        <Kpi etichetta="Articoli presenti" valore={r.articoli} icona="inventario" colore="blu" />
        <Kpi etichetta="Pezzi" valore={r.pezzi} icona="truck" colore="vio" />
        <Kpi etichetta="Valore" valore={euro(r.valore)} sotto="Al costo di acquisto" icona="euro" colore="grn" />
        <Kpi etichetta="Mancano agli ordini" valore={`${r.mancano} pz`} sotto={r.servono ? `Ne servono ${r.servono} per quelli da preparare` : "Nessun ordine da preparare qui"} icona="ordini" colore={r.mancano ? "red" : "grn"} />
      </div>
      <Filtri base={base} campi={FILTRI} valori={valori} riassunto={quanti(elenco.totale, ARTICOLI)} />
      <Tabella colonne={["Codice", "Articolo", "Categoria", { testo: "Qui", n: true }, "Stato", { testo: "In tutta l'azienda", n: true }, ...(modifica ? [{ testo: "Azioni", n: true as const }] : [])]}>
        {elenco.totale === 0 && (
          <tr>
            <td colSpan={modifica ? 7 : 6} className="empty">
              {valori.stato === "mancanti" ? "Non manca nessun pezzo agli ordini da preparare qui." : valori.q || valori.cat ? "Nessun articolo trovato. Prova a cambiare la ricerca o rimuovi i filtri." : "Qui non c'è ancora nessun pezzo: si portano con «Trasferisci» o con un DDT di trasferimento."}
            </td>
          </tr>
        )}
        {elenco.righe.map((a) => {
          const qui = a.giacenze.get(m.codice) ?? 0;
          const stato = statoMagazzino(qui, a.servono);
          const ovunque = [...a.giacenze.values()].reduce((n, x) => n + x, 0);
          return (
            <tr key={a.codice}>
              <td className="small mut">{a.codice}</td>
              <td>
                <Link href={`/inventario/${encodeURIComponent(a.codice)}`}>
                  <b>{a.nome}</b>
                </Link>
              </td>
              <td>
                <Tag>{a.tipo}</Tag>
              </td>
              <td className="n">
                <b>{qui} pz</b>
              </td>
              <td>
                <Tag colore={stato.colore}>{stato.stato}</Tag>
                {a.servono > 0 && <div className="small mut">{a.servono} pz servono agli ordini</div>}
              </td>
              <td className="n mut">{ovunque} pz</td>
              {modifica && (
                <td className="n">
                  <Trasferisci articolo={a} giacenze={a.giacenze} qui={m.codice} mancano={Math.max(0, a.servono - qui)} />
                </td>
              )}
            </tr>
          );
        })}
      </Tabella>
      <Paginatore base={base} parametri={valori} elenco={elenco} nomi={ARTICOLI} />
    </>
  );
}
