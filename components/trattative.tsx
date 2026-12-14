"use client";
import { useOptimistic, useState, useTransition } from "react";
import { FASI, type Ruolo } from "@/lib/dominio";
import { euro, giorno } from "@/lib/formato";
import { spostaTrattativa } from "@/server/commerciale";
import { componi, FinestraModulo } from "./azioni";
import { assegnaResponsabileTrattativa } from "@/server/responsabile-trattativa";
import { mostra } from "./toast";
import { Avatar } from "./ui";

type Scheda = { responsabileId: number; id: number; cliente: string; titolo: string; valore: number; fase: string; prossimaAzione: string; entro: string | null; responsabile: { nome: string; ruolo: Ruolo } };

export function Kanban({ schede, responsabili, puoAssegnare }: { schede: Scheda[]; responsabili: { id: number; nome: string }[]; puoAssegnare: boolean }) {
  const [filtro, setFiltro] = useState("");
  const persone = Array.from(new Map(schede.map((s) => [s.responsabileId, { id: s.responsabileId, nome: s.responsabile.nome }])).values()).sort((a, b) => a.nome.localeCompare(b.nome));
  const [, avvia] = useTransition();
  const [sopra, setSopra] = useState<string | null>(null);
  // la scheda si sposta subito; se il server rifiuta, torna da sola al suo posto
  const [viste, sposta] = useOptimistic(schede, (s, m: { id: number; fase: string }) => s.map((x) => (x.id === m.id ? { ...x, fase: m.fase } : x)));

  const cambia = (id: number, fase: string) => {
    if (viste.find((s) => s.id === id)?.fase === fase) return;
    avvia(async () => {
      sposta({ id, fase });
      mostra(await spostaTrattativa(componi({ id, fase })).catch(() => ({ ok: false, messaggio: "Connessione interrotta. Controlla la rete e riprova." })));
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
              <div key={s.id} className="kc" draggable onDragStart={(e) => e.dataTransfer.setData("text/plain", String(s.id))}>
                <b>{s.cliente}</b>
                <div className="small mut">{s.titolo}</div>
                <div className="row" style={{ marginTop: 6 }}>
                  <b className="small">{euro(s.valore)}</b>
                  <span className="sp" />
                  <Avatar persona={s.responsabile} />
                </div>
                <div className="small" style={{ marginTop: 6 }}>Responsabile: {s.responsabile.nome}</div>
                {puoAssegnare && (
                  <FinestraModulo titolo="Assegna responsabile" bottone="Cambia responsabile" classe="btn" azione={assegnaResponsabileTrattativa} dati={{ id: s.id }} invia="Conferma assegnazione">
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
                <select className="in basso" style={{ marginTop: 8 }} aria-label={`Fase di ${s.titolo}`} value={s.fase} onChange={(e) => cambia(s.id, e.target.value)}>
                  {FASI.map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.nome}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </section>
        );
      })}
    </div>
    </>
  );
}
