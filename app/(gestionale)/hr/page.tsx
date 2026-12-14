import { asc, desc } from "drizzle-orm";
import type { Metadata } from "next";
import { FinestraModulo, Pulsante } from "@/components/azioni";
import { CaricaBusta } from "@/components/hr";
import { Avatar, Campo, Scelta, Schede, Stato, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { bustePaga, staff } from "@/db/schema";
import { NOME_RUOLO, RUOLI } from "@/lib/dominio";
import { euro, giorno, mese, oggi, periodo } from "@/lib/formato";
import { type Persona, richiediPersona } from "@/lib/sessione";
import { richiestePermesso } from "@/server/permessi";
import { creaDipendente, decidiPermesso, impostaAttivo, inviaComunicazione, reimpostaPassword } from "@/server/aziendale";

export const metadata: Metadata = { title: "HR, Buste paga & Permessi" };

async function Permessi() {
  const elenco = await richiestePermesso();
  return (
    <Tabella colonne={["Dipendente", "Tipo", "Periodo", "Motivo", "Stato", "Gestita da", ""]}>
      {elenco.map((p) => (
        <tr key={p.id}>
          <td>
            <Avatar persona={p.persona} /> <b>{p.persona.nome}</b>
          </td>
          <td>{p.tipo}</td>
          <td>{periodo(p.dal, p.al)}</td>
          <td className="small mut">{p.motivo}</td>
          <td>
            <Stato valore={p.stato} />
          </td>
          <td className="small">{p.decisoDa ? p.decisoDa.nome : <span className="mut">—</span>}</td>
          <td className="n">
            {p.stato === "In attesa" && (
              <>
                <Pulsante azione={decidiPermesso} dati={{ id: p.id, esito: "Approvato" }} classe="btn sm ok">
                  Approva
                </Pulsante>{" "}
                <Pulsante azione={decidiPermesso} dati={{ id: p.id, esito: "Rifiutato" }} classe="btn sm dang">
                  Rifiuta
                </Pulsante>
              </>
            )}
          </td>
        </tr>
      ))}
    </Tabella>
  );
}

async function Buste() {
  const elenco = await db().query.bustePaga.findMany({ with: { persona: true }, orderBy: [desc(bustePaga.mese), desc(bustePaga.id)] });
  return (
    <Tabella colonne={["Dipendente", "Mensilità", "Netto", "File PDF", "Stato lettura"]}>
      {elenco.map((b) => (
        <tr key={b.id}>
          <td>
            <Avatar persona={b.persona} /> <b>{b.persona.nome}</b>
          </td>
          <td>{mese(b.mese)}</td>
          <td>
            <b>{euro(b.netto)}</b>
          </td>
          <td className="small">{b.file}</td>
          <td>{b.lettaIl ? <Tag colore="grn">Visualizzato dal dipendente</Tag> : <Tag colore="amb">Non ancora aperto</Tag>}</td>
        </tr>
      ))}
    </Tabella>
  );
}

function Dipendenti({ io, persone }: { io: Persona; persone: Persona[] }) {
  return (
    <Tabella colonne={["Dipendente", "Qualifica", "Contratto", "Contatti", "Accesso"]}>
      {persone.map((p) => (
        <tr key={p.id}>
          <td>
            <Avatar persona={p} /> <b>{p.nome}</b>
            <div className="small mut">{NOME_RUOLO[p.ruolo]}</div>
          </td>
          <td>{p.qualifica}</td>
          <td className="small">
            {p.contratto || "—"} · dal {giorno(p.assuntoIl)}
          </td>
          <td className="small">
            {p.email}
            <br />
            {p.telefono}
          </td>
          <td>
            <div className="row" style={{ gap: 6 }}>
              {!p.authUserId ? <Tag colore="amb">Nessun account</Tag> : !p.attivo ? <Tag colore="red">Disattivato</Tag> : <Tag colore="grn">Attivo</Tag>}
              {p.authUserId && p.id !== io.id && (p.ruolo !== "ceo" || io.ruolo === "ceo") && (
                <>
                  {p.attivo && (
                    <FinestraModulo titolo={`Reimposta password · ${p.nome}`} bottone="Nuova password" classe="btn sm" azione={reimpostaPassword} dati={{ id: p.id }} invia="Genera nuova password">
                      <p style={{ margin: 0 }}>La password attuale smetterà di funzionare e {p.nome} verrà scollegato da tutti i dispositivi.</p>
                    </FinestraModulo>
                  )}
                  <Pulsante azione={impostaAttivo} dati={{ id: p.id, attivo: !p.attivo }} classe={`btn sm ${p.attivo ? "dang" : ""}`}>
                    {p.attivo ? "Disattiva" : "Riattiva"}
                  </Pulsante>
                </>
              )}
            </div>
          </td>
        </tr>
      ))}
    </Tabella>
  );
}

export default async function Hr({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const io = await richiediPersona("/hr");
  const tab = (await searchParams).tab ?? "permessi";
  const persone = await db().select().from(staff).orderBy(asc(staff.id));
  return (
    <>
      <Testata briciole="Amministrazione & HR" titolo="Risorse Umane, Permessi & Buste Paga">
        <FinestraModulo titolo="Nuova comunicazione aziendale" bottone="+ Nuova comunicazione interna" azione={inviaComunicazione} invia="Invia a tutti i dipendenti">
          <div className="grid">
            <Campo etichetta="Oggetto *">
              <input className="in" name="titolo" required placeholder="Es. Orari festività natalizie" />
            </Campo>
            <Campo etichetta="Messaggio *">
              <textarea className="in" name="testo" required />
            </Campo>
          </div>
        </FinestraModulo>
        {tab === "dipendenti" ? (
          <FinestraModulo titolo="Nuovo dipendente" bottone="+ Nuovo dipendente" classe="btn pri" azione={creaDipendente} invia="Crea account">
            <div className="grid g2">
              <Campo etichetta="Nome *">
                <input className="in" name="nome" required placeholder="Es. P. Verdi" />
              </Campo>
              <Campo etichetta="Email aziendale *" aiuto="Sarà il nome utente per accedere">
                <input className="in" type="email" name="email" required />
              </Campo>
              <Campo etichetta="Ruolo nel gestionale">
                <Scelta name="ruolo" defaultValue="comm" voci={RUOLI.filter((r) => r !== "ceo" || io.ruolo === "ceo").map((r) => ({ valore: r, testo: NOME_RUOLO[r] }))} />
              </Campo>
              <Campo etichetta="Qualifica *">
                <input className="in" name="qualifica" required />
              </Campo>
              <Campo etichetta="Telefono">
                <input className="in" name="telefono" />
              </Campo>
              <Campo etichetta="Contratto">
                <input className="in" name="contratto" placeholder="Es. Tempo determinato · 4° liv." />
              </Campo>
              <Campo etichetta="Data assunzione">
                <input className="in" type="date" name="assuntoIl" required defaultValue={oggi()} />
              </Campo>
            </div>
          </FinestraModulo>
        ) : (
          <CaricaBusta persone={persone.filter((p) => p.attivo)} bottone="+ Carica busta paga" classe="btn pri" />
        )}
      </Testata>
      <Schede
        base="/hr"
        attiva={tab}
        voci={[
          ["permessi", "Richieste Permessi & Ferie"],
          ["buste", "Buste Paga emesse"],
          ["dipendenti", "Elenco Dipendenti"],
        ]}
      />
      {tab === "buste" ? <Buste /> : tab === "dipendenti" ? <Dipendenti io={io} persone={persone} /> : <Permessi />}
    </>
  );
}
