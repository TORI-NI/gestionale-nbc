import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Modulo } from "@/components/azioni";
import { AnagraficaIncompleta } from "@/components/cliente";
import { NuovoPreventivo } from "@/components/nuovo-preventivo";
import { Campo, Cronologia, Stato, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti, ordini, preventivi, storico } from "@/db/schema";
import { richiediPersona } from "@/lib/sessione";
import { aggiungiNota, salvaCliente } from "@/server/commerciale";

export const metadata: Metadata = { title: "Cliente" };

export default async function Cliente({ params }: { params: Promise<{ codice: string }> }) {
  await richiediPersona("/clienti");
  const [c] = await db().select().from(clienti).where(eq(clienti.codice, (await params).codice));
  if (!c) notFound();
  const [pv, od, note] = await Promise.all([
    db().select().from(preventivi).where(eq(preventivi.clienteId, c.id)).orderBy(desc(preventivi.id)),
    db().select().from(ordini).where(eq(ordini.clienteId, c.id)).orderBy(desc(ordini.id)),
    db().select().from(storico).where(eq(storico.clienteId, c.id)).orderBy(desc(storico.creatoIl), desc(storico.id)),
  ]);

  return (
    <>
      <Testata briciole={`Clienti › ${c.nome}`} titolo={c.nome} indietro="/clienti" accanto={<Tag colore={c.tipo === "Azienda" ? "vio" : "blu"}>{c.tipo}</Tag>}>
        <NuovoPreventivo clienti={[c]} />
      </Testata>
      <AnagraficaIncompleta cliente={c} />
      <div className="grid side2">
        <div className="card">
          <h2>Anagrafica cliente</h2>
          {/* #62: con una versione nuova il modulo riparte dai dati salvati, mai da quelli vecchi */}
          <Modulo key={c.aggiornatoIl.toISOString()} azione={salvaCliente} dati={{ id: c.id, aggiornatoIl: c.aggiornatoIl.toISOString() }}>
            <div className="grid g2">
              <Campo etichetta="Ragione sociale / Nome *">
                <input className="in" name="nome" defaultValue={c.nome} required />
              </Campo>
              <Campo etichetta="Telefono *">
                <input className="in" name="telefono" defaultValue={c.telefono} />
              </Campo>
              <Campo etichetta="Email (per l'invio dei preventivi) *">
                <input className="in" type="email" name="email" defaultValue={c.email} required />
              </Campo>
              <Campo etichetta={c.tipo === "Azienda" ? "Partita IVA *" : "Partita IVA"}>
                <input className="in" name="piva" inputMode="numeric" defaultValue={c.piva} />
              </Campo>
              <Campo etichetta={c.tipo === "Privato" ? "Codice fiscale *" : "Codice fiscale"}>
                <input className="in" name="codiceFiscale" style={{ textTransform: "uppercase" }} defaultValue={c.codiceFiscale} />
              </Campo>
              <Campo etichetta={c.tipo === "Azienda" ? "Codice SDI / PEC *" : "Codice SDI / PEC"}>
                <input className="in" name="sdi" defaultValue={c.sdi} />
              </Campo>
              <Campo etichetta="Indirizzo consegna *">
                <input className="in" name="indirizzo" defaultValue={c.indirizzo} />
              </Campo>
            </div>
            <button type="submit" className="btn pri" style={{ marginTop: 12 }}>
              Salva anagrafica
            </button>
          </Modulo>
          <h2 style={{ marginTop: 20 }}>Storico contatti &amp; note commerciali</h2>
          <Modulo azione={aggiungiNota} dati={{ id: c.id }} svuota className="row nota">
            <input className="in" name="nota" aria-label="Nuova nota" required placeholder="Es. Sentito via email, chiede preventivo con RTX 4070..." style={{ flex: 1 }} />
            <button type="submit" className="btn pri">
              Salva nota
            </button>
          </Modulo>
          <Cronologia voci={note} vuoto="Nessuna nota registrata." />
        </div>
        <div className="card" style={{ alignSelf: "start" }}>
          <h2>Preventivi ({pv.length})</h2>
          {pv.length === 0 && <div className="small mut">Nessun preventivo</div>}
          {pv.map((p) => (
            <div key={p.id} className="chk">
              <Link href={`/preventivi/${p.codice}`}>
                <b>{p.codice}</b>
              </Link>
              <span className="sp" />
              <Stato valore={p.stato} />
            </div>
          ))}
          <h2 style={{ marginTop: 14 }}>Ordini ({od.length})</h2>
          {od.length === 0 && <div className="small mut">Nessun ordine</div>}
          {od.map((o) => (
            <div key={o.id} className="chk">
              <Link href={`/ordini/${o.codice}`}>
                <b>{o.codice}</b>
              </Link>
              <span className="sp" />
              <Stato valore={o.stato} />
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
