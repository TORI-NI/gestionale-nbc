"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type MouseEvent, useOptimistic, useState, useTransition } from "react";
import { FASI, NOME_RUOLO, transizioneTrattativaConsentita, type Ruolo } from "@/lib/dominio";
import { euro, giorno } from "@/lib/formato";
import { modificaTrattativa, spostaTrattativa } from "@/server/commerciale";
import { Archivia, Elimina, EliminazioneInAttesa } from "./archivio";
import { componi, FinestraModulo } from "./azioni";
import { assegnaResponsabileTrattativa } from "@/server/responsabile-trattativa";
import { mostra } from "./toast";
import { Avatar, Campo, Scelta, Segmenti, Sezione, Stato } from "./ui";

type ClienteScelto = { id: number; nome: string };
type Scheda = { modificabile: boolean; inAttesa: boolean; responsabileId: number; aggiornatoIl: string; id: number; clienteId: number; cliente: string; titolo: string; valore: number; fase: string; prossimaAzione: string; entro: string | null; responsabile: { nome: string; ruolo: Ruolo }; preventivi: { codice: string; stato: string }[] };

/** Campi della trattativa, uguali per crearla e per modificarla: prima di cosa si tratta, poi cosa fare adesso. */
export const CampiTrattativa = ({ clienti, valori: v }: { clienti: ClienteScelto[]; valori: { fase?: string; clienteId?: number; titolo?: string; valore: number; prossimaAzione: string; entro: string | null } }) => (
  <>
    {v.fase && (
      <div className="sez">
        <Segmenti
          etichetta="Fase"
          name="fase"
          valore={v.fase}
          voci={FASI.map((f) => ({ valore: f.id, testo: f.nome, colore: f.id === "vinta" ? "grn" : f.id === "persa" ? "red" : undefined, disabled: !transizioneTrattativaConsentita(v.fase!, f.id) }))}
        />
        <p className="small mut" style={{ margin: "6px 0 0" }}>
          {v.fase === "vinta" || v.fase === "persa" ? "Trattativa conclusa: la fase non si cambia più." : "Vinta e Persa sono definitive: una volta salvate, la fase non si cambia più."}
        </p>
      </div>
    )}
    <Sezione titolo="Trattativa">
      <Campo etichetta="Oggetto *" largo>
        <input className="in forte" name="titolo" required defaultValue={v.titolo} placeholder="Es. 2 Workstation + Monitor" />
      </Campo>
      <Campo etichetta="Cliente *">
        <Scelta name="clienteId" required defaultValue={v.clienteId} voci={clienti.map((c) => ({ valore: c.id, testo: c.nome }))} />
      </Campo>
      <Campo etichetta="Valore stimato €">
        <input className="in" type="number" name="valore" min="0" step="0.01" defaultValue={v.valore} />
      </Campo>
    </Sezione>
    <Sezione titolo="Prossimo passo">
      <Campo etichetta="Cosa fare">
        <input className="in" name="prossimaAzione" defaultValue={v.prossimaAzione} />
      </Campo>
      <Campo etichetta="Entro il">
        <input className="in" type="date" name="entro" defaultValue={v.entro ?? ""} />
      </Campo>
    </Sezione>
  </>
);

/** Preventivi nati dalla trattativa: l'invio e l'accettazione ne aggiornano la fase. */
const PreventiviCollegati = ({ preventivi }: { preventivi: Scheda["preventivi"] }) => (
  <Sezione titolo="Preventivi collegati">
    {preventivi.length === 0 ? (
      <p className="small mut" style={{ margin: 0 }}>
        Nessuno: scegli questa trattativa quando crei un preventivo per il cliente.
      </p>
    ) : (
      preventivi.map((p) => (
        <div key={p.codice} className="row">
          <Link href={`/preventivi/${p.codice}`}>
            <b>{p.codice}</b>
          </Link>
          <Stato valore={p.stato} />
        </div>
      ))
    )}
  </Sezione>
);

/** Un clic in qualsiasi punto della scheda vale come sul suo titolo; dentro la finestra aperta no. */
const apri = (e: MouseEvent<HTMLElement>) => {
  if (!(e.target as Element).closest("button, dialog")) e.currentTarget.querySelector<HTMLButtonElement>("button.apri")?.click();
};

const CambiaResponsabile = ({ s, responsabili }: { s: Scheda; responsabili: { id: number; nome: string }[] }) => (
  <FinestraModulo titolo="Cambia responsabile" sotto={s.titolo} bottone="Cambia responsabile" classe="btn sm" azione={assegnaResponsabileTrattativa} dati={{ id: s.id, aggiornatoIl: s.aggiornatoIl }} invia="Conferma assegnazione" aggiornaDopoSuccesso>
    <Campo etichetta="Nuovo responsabile">
      <select className="in" name="responsabileId" required defaultValue={responsabili.some((p) => p.id === s.responsabileId) ? String(s.responsabileId) : ""}>
        <option value="" disabled>
          Seleziona un responsabile
        </option>
        {responsabili.map((p) => (
          <option key={p.id} value={p.id}>
            {p.nome}
          </option>
        ))}
      </select>
    </Campo>
  </FinestraModulo>
);

export function Kanban({ schede, clienti, responsabili, puoAssegnare, decide }: { schede: Scheda[]; clienti: ClienteScelto[]; responsabili: { id: number; nome: string }[]; puoAssegnare: boolean; decide: boolean }) {
  const [filtro, setFiltro] = useState("");
  const persone = Array.from(new Map(schede.map((s) => [s.responsabileId, { id: s.responsabileId, nome: s.responsabile.nome }])).values()).sort((a, b) => a.nome.localeCompare(b.nome));
  const router = useRouter();
  const [, avvia] = useTransition();
  const [sopra, setSopra] = useState<string | null>(null);
  // la scheda si sposta subito; se il server rifiuta, torna da sola al suo posto
  const [viste, sposta] = useOptimistic(schede, (s, m: { id: number; fase: string }) => s.map((x) => (x.id === m.id ? { ...x, fase: m.fase } : x)));

  const cambia = (id: number, fase: string) => {
    const scheda = viste.find((s) => s.id === id);
    if (!scheda || scheda.fase === fase) return;
    if (!scheda.modificabile) {
      mostra({ ok: false, messaggio: "Modifica non autorizzata." });
      return;
    }
    if (!transizioneTrattativaConsentita(scheda.fase, fase)) {
      mostra({ ok: false, messaggio: "Una trattativa conclusa non può essere spostata." });
      return;
    }
    const origine = FASI.find((f) => f.id === scheda.fase)?.nome ?? scheda.fase;
    const destinazione = FASI.find((f) => f.id === fase)?.nome;
    if (!destinazione) return;
    if (!window.confirm(`Confermi la modifica della trattativa «${scheda.titolo}»?\nCliente: ${scheda.cliente}\n${origine} → ${destinazione}`)) return;
    avvia(async () => {
      sposta({ id, fase });
      const esito = await spostaTrattativa(componi({ id, fase, aggiornatoIl: scheda.aggiornatoIl, cambiati: "fase" })).catch(() => ({ ok: false, messaggio: "Connessione interrotta. Controlla la rete e riprova." }));
      mostra(esito);
      if (esito.ok) router.refresh();
    });
  };

  return (
    <>
    <label className="row" style={{ marginBottom: 12 }}>Responsabile
      <select className="in" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
        <option value="">Tutti i responsabili</option>
        {persone.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
      </select>
    </label>
    <div className="kan">
      {FASI.map((f) => {
        const qui = viste.filter((s) => s.fase === f.id && (!filtro || String(s.responsabileId) === filtro));
        return (
          <section
            key={f.id}
            aria-label={f.nome}
            className={`col ${sopra === f.id ? "drop" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setSopra(f.id);
            }}
            onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setSopra(null)}
            onDrop={(e) => {
              e.preventDefault();
              setSopra(null);
              const id = Number(e.dataTransfer.getData("text/plain"));
              if (id) cambia(id, f.id);
            }}
          >
            <div className="row" style={{ marginBottom: 8 }}>
              <b>{f.nome}</b>
              <span className="sp" />
              <span className="small mut">{qui.length}</span>
            </div>
            {qui.map((s) => (
              <div key={s.id} className={`kc ${s.modificabile ? "clic" : ""}`} onClick={apri} draggable={s.modificabile && FASI.some((f) => f.id !== s.fase && transizioneTrattativaConsentita(s.fase, f.id))} onDragStart={(e) => {
                // con una finestra aperta si sta selezionando testo, non spostando la scheda
                if (e.currentTarget.querySelector("dialog[open]")) e.preventDefault();
                else e.dataTransfer.setData("text/plain", String(s.id));
              }}>
                {s.modificabile ? (
                  <FinestraModulo
                    titolo={s.cliente}
                    sotto={s.titolo}
                    bottone={s.cliente}
                    nomeAccessibile={`Apri la trattativa ${s.titolo} di ${s.cliente}`}
                    classe="apri"
                    azione={modificaTrattativa}
                    dati={{ id: s.id, aggiornatoIl: s.aggiornatoIl }}
                    invia="Salva modifiche"
                    aggiornaDopoSuccesso
                    coda={
                      <div className="mdp">
                        <Avatar persona={s.responsabile} />
                        <div>
                          <b>{s.responsabile.nome}</b>
                          <div className="small mut">Responsabile · {NOME_RUOLO[s.responsabile.ruolo]}</div>
                        </div>
                        <span className="sp" />
                        {puoAssegnare && <CambiaResponsabile s={s} responsabili={responsabili} />}
                      </div>
                    }
                    azioni={
                      <>
                        <Archivia tipo="Trattativa" id={s.id} nome={`la trattativa «${s.titolo}»`} />
                        {!s.inAttesa && <Elimina tipo="Trattativa" id={s.id} nome={`la trattativa «${s.titolo}»`} decide={decide} />}
                      </>
                    }
                  >
                    {s.inAttesa && <EliminazioneInAttesa style={{ marginBottom: 16 }} />}
                    {/* il cliente attuale resta tra le scelte anche se nel frattempo è stato disattivato */}
                    <CampiTrattativa clienti={clienti.some((c) => c.id === s.clienteId) ? clienti : [{ id: s.clienteId, nome: s.cliente }, ...clienti]} valori={s} />
                    <PreventiviCollegati preventivi={s.preventivi} />
                  </FinestraModulo>
                ) : (
                  <b>{s.cliente}</b>
                )}
                <div className="small mut">{s.titolo}</div>
                <div className="row" style={{ marginTop: 6 }}>
                  <b className="small">{euro(s.valore)}</b>
                  <span className="sp" />
                  <Avatar persona={s.responsabile} />
                </div>
                <div className="small" style={{ marginTop: 6 }}>Responsabile: {s.responsabile.nome}</div>
                {s.prossimaAzione && (
                  <div className="small mut" style={{ marginTop: 6 }}>
                    → {s.prossimaAzione}
                    {s.entro && ` (entro ${giorno(s.entro)})`}
                  </div>
                )}
                {s.preventivi.length > 0 && <div className="small mut" style={{ marginTop: 6 }}>Preventivi: {s.preventivi.map((p) => p.codice).join(", ")}</div>}
                {!s.modificabile && <div className="small mut" style={{ marginTop: 6 }}>Sola consultazione</div>}
                {s.inAttesa && <EliminazioneInAttesa style={{ marginTop: 8 }} />}
              </div>
            ))}
          </section>
        );
      })}
    </div>
    </>
  );
}
