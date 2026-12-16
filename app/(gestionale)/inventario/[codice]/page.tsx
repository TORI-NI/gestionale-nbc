import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Archivia, AvvisoArchivio, AvvisoEliminazione, Elimina, Ripristina } from "@/components/archivio";
import { ModificaArticolo } from "@/components/articolo";
import { AggiornaGiacenza } from "@/components/giacenza";
import { Link } from "@/components/link";
import { Trasferisci } from "@/components/trasferisci";
import { Kpi, Paginatore, Tabella, Tag, Testata } from "@/components/ui";
import { CENTRALE, nomeMagazzino } from "@/lib/dominio";
import { euro, istante } from "@/lib/formato";
import { statoMagazzino } from "@/lib/magazzini";
import { decideEliminazioni, puoArchiviare } from "@/lib/permessi-archivio";
import { richiediPersona } from "@/lib/sessione";
import { schedaArticolo } from "@/server/articolo";
import { giacenzeArticolo } from "@/server/elenchi";
import { eliminazioniAperte } from "@/server/eliminazioni";

export const metadata: Metadata = { title: "Articolo" };

export default async function Articolo({ params, searchParams }: { params: Promise<{ codice: string }>; searchParams: Promise<{ pagina?: string }> }) {
  const io = await richiediPersona("/inventario");
  const magazzino = puoArchiviare("Articolo", io.ruolo, io.id);
  const scheda = await schedaArticolo(decodeURIComponent((await params).codice), (await searchParams).pagina);
  if (!scheda) notFound();
  const { articolo: a, movimenti, entrate, uscite } = scheda;
  const sottoScorta = a.qty <= a.soglia;
  const decide = decideEliminazioni(io.ruolo);
  const [eliminazioni, magazzini] = await Promise.all([eliminazioniAperte("Articolo"), giacenzeArticolo(a.codice)]);
  const daEliminare = eliminazioni.get(a.codice);
  const comune = { tipo: "Articolo", id: a.codice, nome: a.nome } as const;

  return (
    <>
      <Testata sezione="/inventario" briciole={[[a.codice]]} titolo={a.nome} indietro="/inventario" sotto={a.ean ? `Codice a barre ${a.ean}` : "Nessun codice a barre"} accanto={
          <>
            <Tag>{a.tipo}</Tag> {!a.attivo && <Tag>Archiviato</Tag>}
          </>
        }
      >
        {magazzino && (
          <>
            <ModificaArticolo a={a} />
            <AggiornaGiacenza codice={a.codice} nome={a.nome} qty={a.qty} />
            {a.attivo && <Archivia {...comune} />}
            {!daEliminare && <Elimina {...comune} decide={decide} />}
          </>
        )}
        <Link className="btn" href="/inventario">
          Torna all&apos;inventario
        </Link>
      </Testata>
      {!a.attivo && daEliminare?.stato !== "Programmata" && (
        <AvvisoArchivio testo="Articolo archiviato" motivo={a.motivoArchivio} il={a.archiviatoIl} da={a.archiviatoDa?.nome}>
          {magazzino && <Ripristina {...comune} classe="btn sm" />}
        </AvvisoArchivio>
      )}
      <AvvisoEliminazione eliminazione={daEliminare} nome={a.nome} decide={decide} />
      <div className="grid g4">
        <Kpi etichetta="Giacenza" valore={`${a.qty} pz`} sotto={sottoScorta ? `Sotto scorta (soglia ${a.soglia})` : `Soglia minima ${a.soglia}`} icona="inventario" colore={sottoScorta ? "red" : "grn"} />
        <Kpi etichetta="Prezzo vendita" valore={euro(a.prezzo)} sotto={`Costo ${euro(a.costo)}`} icona="euro" colore="blu" />
        <Kpi etichetta="Entrate totali" valore={`+${entrate} pz`} sotto="Somma dei carichi" icona="truck" colore="grn" />
        <Kpi etichetta="Uscite totali" valore={`−${uscite} pz`} sotto="Somma dei prelievi" icona="ordini" colore="red" />
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <div className="row" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>Dove si trova</h2>
          <span className="sp" />
          {magazzino && a.attivo && <Trasferisci articolo={a} giacenze={new Map(magazzini.map((m) => [m.magazzino, m.qty]))} qui={CENTRALE} />}
        </div>
        <div className="grid g3">
          {magazzini.map((m) => {
            const stato = statoMagazzino(m.qty, m.servono);
            return (
              <div key={m.magazzino}>
                <Link href={`/inventario/magazzini/${m.magazzino}`}>{nomeMagazzino(m.magazzino)}</Link>
                <div className="row" style={{ marginTop: 4 }}>
                  <b>{m.qty} pz</b> <Tag colore={stato.colore}>{stato.stato}</Tag>
                </div>
                {m.servono > 0 && <div className="small mut">{m.servono} pz servono agli ordini da preparare</div>}
              </div>
            );
          })}
        </div>
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h2>Movimenti di {a.codice}</h2>
        <Tabella colonne={["Quando", "Chi", { testo: "Variazione", n: true }, "Causale", "Ordine"]}>
          {movimenti.totale === 0 && (
            <tr>
              <td colSpan={5} className="empty">
                Nessun movimento registrato per questo articolo.
              </td>
            </tr>
          )}
          {movimenti.righe.map((m) => (
            <tr key={m.id}>
              <td className="small mut">{istante(m.quando)}</td>
              <td>{m.chi}</td>
              <td className={`n ${m.delta > 0 ? "ok-i" : "ko-i"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
              <td>{m.causale}</td>
              <td>{m.ordine ? <Link href={`/ordini/${m.ordine}`}>{m.ordine}</Link> : <span className="mut">—</span>}</td>
            </tr>
          ))}
        </Tabella>
        <Paginatore base={`/inventario/${encodeURIComponent(a.codice)}`} elenco={movimenti} nomi={["movimento", "movimenti"]} />
      </div>
    </>
  );
}
