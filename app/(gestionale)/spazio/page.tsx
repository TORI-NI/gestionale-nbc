import { desc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { CampoAuto, FinestraModulo, Modulo, Pulsante } from "@/components/azioni";
import { ApriBusta } from "@/components/busta";
import { Campo, Scelta, Schede, Stato, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { bustePaga, comunicazioni, comunicazioniLetture, documenti } from "@/db/schema";
import { NOME_RUOLO, TIPI_PERMESSO } from "@/lib/dominio";
import { euro, giorno, isoData, mese, oggi, periodo } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { cambiaPassword } from "@/server/accesso";
import { confermaLettura, richiediPermesso, salvaTelefono } from "@/server/aziendale";
import { richiestePermesso } from "@/server/permessi";

export const metadata: Metadata = { title: "Il mio spazio" };

export default async function Spazio({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const io = await richiediPersona("/spazio");
  const tab = (await searchParams).tab ?? "profilo";
  const [buste, richieste, avvisi, documentiAziendali] = await Promise.all([
    db().select().from(bustePaga).where(eq(bustePaga.staffId, io.id)).orderBy(desc(bustePaga.mese)),
    richiestePermesso(io.id),
    db().query.comunicazioni.findMany({ with: { autore: { columns: { nome: true, ruolo: true } }, letture: { where: eq(comunicazioniLetture.staffId, io.id) } }, orderBy: [desc(comunicazioni.creatoIl), desc(comunicazioni.id)] }),
    db().select().from(documenti).orderBy(documenti.id),
  ]);
  const nuove = buste.filter((b) => !b.lettaIl).length;
  const daLeggere = avvisi.filter((c) => c.letture.length === 0).length;

  return (
    <>
      <Testata briciole="Area Personale" titolo={`Il mio spazio · ${io.nome}`} accanto={<Tag colore="blu">{NOME_RUOLO[io.ruolo]}</Tag>}>
        <FinestraModulo titolo="Richiedi permesso o ferie" bottone="+ Richiedi permesso / ferie" classe="btn pri" azione={richiediPermesso} invia="Invia ad Amministrazione">
          <div className="grid g2">
            <Campo etichetta="Tipo richiesta">
              <Scelta name="tipo" voci={TIPI_PERMESSO} />
            </Campo>
            <Campo etichetta="Motivo">
              <input className="in" name="motivo" placeholder="Facoltativo" />
            </Campo>
            <Campo etichetta="Dal *">
              <input className="in" type="date" name="dal" required defaultValue={oggi()} />
            </Campo>
            <Campo etichetta="Al *">
              <input className="in" type="date" name="al" required defaultValue={oggi()} />
            </Campo>
          </div>
        </FinestraModulo>
      </Testata>
      <Schede
        base="/spazio"
        attiva={tab}
        voci={[
          ["profilo", "Il mio profilo"],
          ["buste", `Buste paga & Documenti (${nuove})`],
          ["permessi", "Le mie richieste permessi"],
          ["com", `Comunicazioni aziendali (${daLeggere})`],
        ]}
      />

      {tab === "buste" ? (
        <div className="grid g2">
          <div className="card">
            <h2>Le mie Buste Paga (area privata)</h2>
            {buste.length === 0 && <div className="empty">Nessuna busta paga caricata al momento.</div>}
            {buste.map((b) => (
              <div key={b.id} className="chk">
                <div>
                  <b>{mese(b.mese)}</b>
                  <div className="small mut">
                    {b.file} · {euro(b.netto)}
                  </div>
                </div>
                <span className="sp" />
                {b.lettaIl ? <Tag>Letto</Tag> : <Tag colore="grn">Nuovo</Tag>}
                <ApriBusta id={b.id} nome={io.nome} periodo={mese(b.mese)} netto={euro(b.netto)} />
              </div>
            ))}
          </div>
          <div className="card">
            <h2>Documenti aziendali condivisi</h2>
            {documentiAziendali.map((d) => (
              <div key={d.id} className="chk">
                <div>
                  <b>{d.titolo}</b>
                  <div className="small mut">
                    {d.tipo} · {giorno(d.data)}
                  </div>
                </div>
              </div>
            ))}
            <p className="small mut">Lo scaricamento dei file arriverà con l&apos;archivio documenti.</p>
          </div>
        </div>
      ) : tab === "permessi" ? (
        <Tabella colonne={["Tipo", "Periodo", "Motivo", "Stato", "Gestita da"]}>
          {richieste.length === 0 && (
            <tr>
              <td colSpan={5} className="empty">
                Non hai ancora inviato richieste.
              </td>
            </tr>
          )}
          {richieste.map((p) => (
            <tr key={p.id}>
              <td>
                <b>{p.tipo}</b>
              </td>
              <td>{periodo(p.dal, p.al)}</td>
              <td>{p.motivo}</td>
              <td>
                <Stato valore={p.stato} />
              </td>
              <td className="small">{p.decisoDa ? p.decisoDa.nome : <span className="mut">—</span>}</td>
            </tr>
          ))}
        </Tabella>
      ) : tab === "com" ? (
        <div className="grid" style={{ gap: 10 }}>
          {avvisi.map((c) => {
            const letta = c.letture.length > 0;
            return (
              <article key={c.id} className="card">
                <div className="row">
                  <b>{c.titolo}</b>
                  {letta ? <Tag>Letta</Tag> : <Tag colore="amb">Da leggere</Tag>}
                  <span className="sp" />
                  <span className="small mut">
                    {giorno(isoData(c.creatoIl))} · {c.autore.nome}
                  </span>
                </div>
                <p style={{ margin: "8px 0", whiteSpace: "pre-line" }}>{c.testo}</p>
                {!letta && (
                  <Pulsante azione={confermaLettura} dati={{ id: c.id }} classe="btn sm ok">
                    Conferma lettura
                  </Pulsante>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="grid g2">
          <div className="card">
            <h2>Profilo interno all&apos;azienda</h2>
            <div className="grid g2">
              <Campo etichetta="Nome e Cognome">
                <input className="in" value={io.nome} readOnly />
              </Campo>
              <Campo etichetta="Qualifica">
                <input className="in" value={io.qualifica} readOnly />
              </Campo>
              <Campo etichetta="Email aziendale">
                <input className="in" value={io.email} readOnly />
              </Campo>
              <Campo etichetta="Telefono aziendale">
                <CampoAuto azione={salvaTelefono} nome="telefono" valore={io.telefono} etichetta="Telefono aziendale" className="in" type="tel" />
              </Campo>
              <Campo etichetta="Contratto">
                <input className="in" value={io.contratto} readOnly />
              </Campo>
              <Campo etichetta="Data assunzione">
                <input className="in" value={giorno(io.assuntoIl)} readOnly />
              </Campo>
            </div>
          </div>
          <div className="grid" style={{ alignContent: "start" }}>
            <div className="card">
              <h2>Riepilogo personale</h2>
              <div className="chk">
                Ferie residue stimate: <span className="sp" />
                <b>{io.ferieResidue} giorni</b>
              </div>
              <div className="chk">
                Buste paga disponibili: <span className="sp" />
                <b>{buste.length}</b>
              </div>
              <div className="chk">
                Comunicazioni non lette: <span className="sp" />
                <b>{daLeggere}</b>
              </div>
            </div>
            <div className="card">
              <h2>Cambia password</h2>
              <Modulo azione={cambiaPassword} svuota className="grid">
                <Campo etichetta="Password attuale">
                  <input className="in" type="password" name="attuale" autoComplete="current-password" required />
                </Campo>
                <Campo etichetta="Nuova password (almeno 10 caratteri)">
                  <input className="in" type="password" name="nuova" autoComplete="new-password" minLength={10} required />
                </Campo>
                <Campo etichetta="Ripeti nuova password">
                  <input className="in" type="password" name="conferma" autoComplete="new-password" minLength={10} required />
                </Campo>
                <button type="submit" className="btn pri" style={{ justifySelf: "start" }}>
                  Aggiorna password
                </button>
              </Modulo>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
