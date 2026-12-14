import { asc, desc, eq, ne } from "drizzle-orm";
import type { Metadata } from "next";
import { FinestraModulo, Pulsante } from "@/components/azioni";
import { CaricaBolla } from "@/components/bolla";
import { Campo, Scelta, Schede, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { articoli, ddt, movimenti, staff } from "@/db/schema";
import { euro, giorno, istante } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { creaArticolo, rettificaGiacenza } from "@/server/operativo";

export const metadata: Metadata = { title: "Inventario & DDT" };

async function Giacenze({ modifica }: { modifica: boolean }) {
  const elenco = await db().select().from(articoli).where(ne(articoli.tipo, "Servizio")).orderBy(asc(articoli.tipo), asc(articoli.nome));
  return (
    <Tabella colonne={["Codice", "Articolo", "Categoria", { testo: "Prezzo", n: true }, { testo: "Disponibili", n: true }, ...(modifica ? [{ testo: "Movimenti rapidi", n: true as const }] : [])]}>
      {elenco.map((a) => (
        <tr key={a.codice}>
          <td className="small mut">{a.codice}</td>
          <td>
            <b>{a.nome}</b>
          </td>
          <td>
            <Tag>{a.tipo}</Tag>
          </td>
          <td className="n">{euro(a.prezzo)}</td>
          <td className="n">{a.qty <= a.soglia ? <Tag colore="red">{a.qty} pz (Sotto scorta)</Tag> : <Tag colore="grn">{a.qty} pz</Tag>}</td>
          {modifica && (
            <td className="n">
              <Pulsante azione={rettificaGiacenza} dati={{ codice: a.codice, delta: -1 }} classe="btn sm">
                <span aria-label={`Togli un pezzo di ${a.nome}`}>−1</span>
              </Pulsante>{" "}
              <Pulsante azione={rettificaGiacenza} dati={{ codice: a.codice, delta: 1 }} classe="btn sm">
                <span aria-label={`Aggiungi un pezzo di ${a.nome}`}>+1</span>
              </Pulsante>
            </td>
          )}
        </tr>
      ))}
    </Tabella>
  );
}

async function Movimenti() {
  const elenco = await db()
    .select({ id: movimenti.id, quando: movimenti.creatoIl, delta: movimenti.delta, causale: movimenti.causale, articolo: articoli.nome, chi: staff.nome })
    .from(movimenti)
    .innerJoin(articoli, eq(articoli.codice, movimenti.articoloCodice))
    .innerJoin(staff, eq(staff.id, movimenti.staffId))
    .orderBy(desc(movimenti.id))
    .limit(100);
  return (
    <Tabella colonne={["Quando", "Articolo", { testo: "Variazione", n: true }, "Causale", "Chi"]}>
      {elenco.length === 0 && (
        <tr>
          <td colSpan={5} className="empty">
            Nessun movimento registrato.
          </td>
        </tr>
      )}
      {elenco.map((m) => (
        <tr key={m.id}>
          <td className="small mut">{istante(m.quando)}</td>
          <td>
            <b>{m.articolo}</b>
          </td>
          <td className={`n ${m.delta > 0 ? "ok-i" : "ko-i"}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
          <td>{m.causale}</td>
          <td>{m.chi}</td>
        </tr>
      ))}
    </Tabella>
  );
}

async function Documenti() {
  const elenco = await db().select().from(ddt).orderBy(desc(ddt.id));
  return (
    <Tabella colonne={["N. DDT", "Data", "Cliente / Destinazione", "Corriere & Tracking", ""]}>
      {elenco.map((d) => (
        <tr key={d.id}>
          <td>
            <b>{d.numero}</b>
          </td>
          <td>{giorno(d.data)}</td>
          <td>
            <b>{d.destinatario}</b>
            <div className="small mut">{d.indirizzo}</div>
          </td>
          <td className="small">
            {d.corriere ?? "Da assegnare"} · {d.tracking || "—"}
          </td>
          <td className="n">
            <a className="btn sm" href={`/stampa/ddt/${d.numero}`} target="_blank">
              Apri / Stampa PDF
            </a>
          </td>
        </tr>
      ))}
    </Tabella>
  );
}

export default async function Inventario({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const io = await richiediPersona("/inventario");
  const tab = (await searchParams).tab ?? "giacenze";
  const modifica = io.ruolo !== "tec";
  return (
    <>
      <Testata briciole="Inventario & DDT" titolo="Inventario, OCR & DDT">
        {modifica && (
          <>
            <CaricaBolla />
            <FinestraModulo titolo="Nuovo articolo magazzino" bottone="+ Nuovo articolo" classe="btn pri" azione={creaArticolo} invia="Salva">
              <div className="grid g2">
                <Campo etichetta="Codice *">
                  <input className="in" name="codice" required placeholder="Es. MON-32U" />
                </Campo>
                <Campo etichetta="Nome *">
                  <input className="in" name="nome" required placeholder='Es. Monitor 32" 4K' />
                </Campo>
                <Campo etichetta="Categoria">
                  <Scelta name="tipo" voci={["Componente", "Periferica", "Software"]} />
                </Campo>
                <Campo etichetta="Costo acquisto €">
                  <input className="in" type="number" name="costo" min="0" step="0.01" required />
                </Campo>
                <Campo etichetta="Prezzo vendita €">
                  <input className="in" type="number" name="prezzo" min="0" step="0.01" required />
                </Campo>
                <Campo etichetta="Quantità iniziale">
                  <input className="in" type="number" name="qty" min="0" defaultValue="0" required />
                </Campo>
                <Campo etichetta="Soglia minima avviso">
                  <input className="in" type="number" name="soglia" min="0" defaultValue="2" required />
                </Campo>
              </div>
            </FinestraModulo>
          </>
        )}
      </Testata>
      <Schede
        base="/inventario"
        attiva={tab}
        voci={[
          ["giacenze", "Giacenze magazzino"],
          ["movimenti", "Movimenti"],
          ["ddt", "Documenti di Trasporto (DDT)"],
        ]}
      />
      {tab === "ddt" ? <Documenti /> : tab === "movimenti" ? <Movimenti /> : <Giacenze modifica={modifica} />}
    </>
  );
}
