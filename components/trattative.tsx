"use client";
import { useRouter } from "next/navigation";
import { type MouseEvent, useOptimistic, useState, useTransition } from "react";
import { FASI, transizioneTrattativaConsentita, type Ruolo } from "@/lib/dominio";
import { euro, giorno } from "@/lib/formato";
import { modificaTrattativa, spostaTrattativa } from "@/server/commerciale";
import { Archivia, Elimina, EliminazioneInAttesa } from "./archivio";
import { componi, FinestraModulo } from "./azioni";
import { assegnaResponsabileTrattativa } from "@/server/responsabile-trattativa";
import { mostra } from "./toast";
import { Avatar, Campo, Scelta } from "./ui";

type ClienteScelto = { id: number; nome: string };
type Scheda = { modificabile: boolean; inAttesa: boolean; responsabileId: number; aggiornatoIl: string; id: number; clienteId: number; cliente: string; titolo: string; valore: number; fase: string; prossimaAzione: string; entro: string | null; responsabile: { nome: string; ruolo: Ruolo } };

/** Campi della trattativa, uguali per crearla e per modificarla. */
export const CampiTrattativa = ({ clienti, valori: v }: { clienti: ClienteScelto[]; valori: { fase?: string; clienteId?: number; titolo?: string; valore: number; prossimaAzione: string; entro: string | null } }) => (
  <div className="grid g2">
    <Campo etichetta="Cliente">
      <Scelta name="clienteId" required defaultValue={v.clienteId} voci={clienti.map((c) => ({ valore: c.id, testo: c.nome }))} />
    </Campo>
    <Campo etichetta="Oggetto *">
      <input className="in" name="titolo" required defaultValue={v.titolo} placeholder="Es. 2 Workstation + Monitor" />
    </Campo>
    <Campo etichetta="Valore stimato €">
      <input className="in" type="number" name="valore" min="0" step="0.01" defaultValue={v.valore} />
    </Campo>
    <Campo etichetta="Prossima azione">
      <input className="in" name="prossimaAzione" defaultValue={v.prossimaAzione} />
    </Campo>
    <Campo etichetta="Entro il">
      <input className="in" type="date" name="entro" defaultValue={v.entro ?? ""} />
    </Campo>
    {v.fase && (
      <Campo etichetta="Fase" aiuto="Vinta e persa sono definitive: dopo non si sposta più">
        <select className="in" name="fase" defaultValue={v.fase}>
          {FASI.map((f) => (
            <option key={f.id} value={f.id} disabled={!transizioneTrattativaConsentita(v.fase!, f.id)}>
              {f.nome}
            </option>
          ))}
        </select>
      </Campo>
    )}
  </div>
);

/** Un clic in qualsiasi punto della scheda vale come sul suo titolo; pulsanti e finestre aperte fanno il loro lavoro. */
const apri = (e: MouseEvent<HTMLElement>) => {
  if (!(e.target as Element).closest("button, dialog")) e.currentTarget.querySelector<HTMLButtonElement>("button.apri")?.click();
};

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
                  <FinestraModulo titolo="Modifica trattativa" bottone={s.cliente} nomeAccessibile={`Modifica la trattativa ${s.titolo} di ${s.cliente}`} classe="apri" azione={modificaTrattativa} dati={{ id: s.id, aggiornatoIl: s.aggiornatoIl }} invia="Salva modifiche" aggiornaDopoSuccesso>
                    {/* il cliente attuale resta tra le scelte anche se nel frattempo è stato disattivato */}
                    <CampiTrattativa clienti={clienti.some((c) => c.id === s.clienteId) ? clienti : [{ id: s.clienteId, nome: s.cliente }, ...clienti]} valori={s} />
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
                {puoAssegnare && (
                  <FinestraModulo titolo="Assegna responsabile" bottone="Cambia responsabile" classe="btn" azione={assegnaResponsabileTrattativa} dati={{ id: s.id, aggiornatoIl: s.aggiornatoIl }} invia="Conferma assegnazione">
                    <p>{s.titolo} — responsabile attuale: {s.responsabile.nome}</p>
                    <label>Nuovo responsabile
                      <select className="in" name="responsabileId" required defaultValue={responsabili.some((p) => p.id === s.responsabileId) ? String(s.responsabileId) : ""}>
                        <option value="" disabled>Seleziona un responsabile</option>
                        {responsabili.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
                      </select>
                    </label>
                  </FinestraModulo>
                )}
                {s.prossimaAzione && (
                  <div className="small mut" style={{ marginTop: 6 }}>
                    → {s.prossimaAzione}
                    {s.entro && ` (entro ${giorno(s.entro)})`}
                  </div>
                )}
                {!s.modificabile && <div className="small mut" style={{ marginTop: 6 }}>Sola consultazione</div>}
                {s.inAttesa && <EliminazioneInAttesa style={{ marginTop: 8 }} />}
                {s.modificabile && (
                  <div className="row" style={{ marginTop: 8, gap: 6 }}>
                    <Archivia tipo="Trattativa" id={s.id} nome={`la trattativa «${s.titolo}»`} classe="btn sm" />
                    {!s.inAttesa && <Elimina tipo="Trattativa" id={s.id} nome={`la trattativa «${s.titolo}»`} classe="btn sm" decide={decide} />}
                  </div>
                )}
              </div>
            ))}
          </section>
        );
      })}
    </div>
    </>
  );
}
