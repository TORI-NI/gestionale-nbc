"use client";
import { useRouter } from "next/navigation";
import { type MouseEvent, useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { FASI, NOME_RUOLO, nomeStatoPreventivo, type Ruolo, type StatoPreventivo, bloccoFase, transizioneTrattativaConsentita, trattativaConclusa as conclusa } from "@/lib/dominio";
import { euro, giorno, oggi } from "@/lib/formato";
import { modificaTrattativa, spostaTrattativa } from "@/server/commerciale";
import { assegnaResponsabileTrattativa } from "@/server/responsabile-trattativa";
import { Archivia, Elimina, EliminazioneInAttesa } from "./archivio";
import { FinestraModulo, componi } from "./azioni";
import { Icona } from "./icona";
import { Link } from "./link";
import { type ModelloSalvato, NuovoPreventivo } from "./nuovo-preventivo";
import { mostra } from "./toast";
import { Avatar, Campo, Scelta, Segmenti, Sezione, Stato, Tag } from "./ui";

type ClienteScelto = { id: number; nome: string };
/** Preventivo che si può collegare; `trattativaId` dice a quale trattativa appartiene già. */
export type Collegabile = { id: number; codice: string; titolo: string; stato: StatoPreventivo; clienteId: number; netto: number; trattativaId: number | null; archiviato: boolean };
type Scheda = { modificabile: boolean; inAttesa: boolean; responsabileId: number; aggiornatoIl: string; id: number; clienteId: number; cliente: string; titolo: string; valore: number; fase: string; prossimaAzione: string; entro: string | null; responsabile: { nome: string; ruolo: Ruolo } };
type Valori = { id?: number; fase?: string; clienteId?: number; titolo?: string; valore: number; prossimaAzione: string; entro: string | null };

const nomeFase = (id: string) => FASI.find((f) => f.id === id)?.nome ?? id;

/** Campi della trattativa, uguali per crearla e per modificarla: prima di cosa si tratta, poi cosa fare adesso. */
export function CampiTrattativa({ clienti, preventivi, valori: v }: { clienti: ClienteScelto[]; preventivi: Collegabile[]; valori: Valori }) {
  const [fase, setFase] = useState(v.fase);
  const [clienteId, setClienteId] = useState(v.clienteId ?? clienti[0]?.id);
  const prima = v.id ? preventivi.filter((p) => p.trattativaId === v.id).map((p) => p.id) : [];
  const [scelti, setScelti] = useState(prima);
  const suoi = preventivi.filter((p) => p.clienteId === clienteId && (p.trattativaId === null || p.trattativaId === v.id));
  const blocco = v.fase && fase ? bloccoFase(v.fase, fase, suoi.filter((p) => scelti.includes(p.id))) : null;
  return (
    <>
      {v.fase && (
        <div className="sez">
          <Segmenti
            etichetta="Fase"
            name="fase"
            valore={v.fase}
            cambia={setFase}
            voci={FASI.map((f) => ({ valore: f.id, testo: f.nome, colore: f.id === "vinta" ? "grn" : f.id === "persa" ? "red" : undefined, disabled: !transizioneTrattativaConsentita(v.fase!, f.id) }))}
          />
          {blocco ? (
            <div className="alert a-amb" role="status" style={{ margin: "10px 0 0" }}>
              {blocco}
            </div>
          ) : (
            <p className="small mut" style={{ margin: "6px 0 0" }}>
              {conclusa(v.fase) ? "Trattativa conclusa: la fase non si cambia più." : "Vinta e Persa sono definitive: una volta salvate, la fase non si cambia più."}
            </p>
          )}
        </div>
      )}
      <Sezione titolo="Trattativa">
        <Campo etichetta="Oggetto *" largo>
          <input className="in forte" name="titolo" required defaultValue={v.titolo} placeholder="Es. 2 Workstation + Monitor" />
        </Campo>
        <Campo etichetta="Cliente *">
          <Scelta
            name="clienteId"
            required
            defaultValue={v.clienteId}
            onChange={(e) => {
              const scelto = Number(e.target.value);
              setClienteId(scelto);
              // un preventivo non può essere di un cliente diverso: con un altro cliente la scelta riparte
              setScelti(scelto === v.clienteId ? prima : []);
            }}
            voci={clienti.map((c) => ({ valore: c.id, testo: c.nome }))}
          />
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
      <Sezione titolo="Preventivi collegati" nota="Quelli di questo cliente, se non sono già di un'altra trattativa">
        <input type="hidden" name="preventivi" value={scelti.join(",")} data-prima={prima.join(",")} />
        {suoi.length === 0 ? (
          <p className="small mut largo" style={{ margin: 0 }}>
            Questo cliente non ha preventivi da collegare.
          </p>
        ) : (
          <ul className="scelte largo">
            {suoi.map((p) => (
              <li key={p.id}>
                <label>
                  <input type="checkbox" checked={scelti.includes(p.id)} onChange={(e) => setScelti(e.target.checked ? [...scelti, p.id] : scelti.filter((id) => id !== p.id))} />
                  <span>
                    <b>{p.codice}</b> <Stato valore={p.stato} testo={nomeStatoPreventivo(p.stato)} /> {p.archiviato && <Tag>Archiviato</Tag>}
                    <small>
                      {p.titolo} · {euro(p.netto)} + IVA
                    </small>
                  </span>
                </label>
                <Link className="btn sm" href={`/preventivi/${p.codice}`} aria-label={`Apri il preventivo ${p.codice}`}>
                  Apri
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Sezione>
    </>
  );
}

/** Un preventivo nuovo nasce già collegato; sta fuori dal modulo, perché apre la propria finestra. */
const CreaPreventivo = ({ s, modelli }: { s: Scheda; modelli: ModelloSalvato[] }) => (
  <div className="mdp">
    <Icona nome="preventivi" />
    <div>
      <b>Serve un preventivo nuovo?</b>
      <div className="small mut">Nasce già collegato a questa trattativa</div>
    </div>
    <span className="sp" />
    <NuovoPreventivo trattativa={s} modelli={modelli} />
  </div>
);

const Codici = ({ preventivi }: { preventivi: Collegabile[] }) =>
  preventivi.map((p) => (
    <span key={p.id} className="row" style={{ gap: "4px 6px" }}>
      <b>{p.codice}</b> <Stato valore={p.stato} testo={nomeStatoPreventivo(p.stato)} /> {p.archiviato && <Tag>Archiviato</Tag>}
    </span>
  ));

/** Conferma di uno spostamento sulla lavagna, con l'esito del controllo sui preventivi collegati. */
function ConfermaSpostamento({ s, collegati, verso, chiudi, conferma, apriScheda }: { s: Scheda; collegati: Collegabile[]; verso: string; chiudi: () => void; conferma: () => void; apriScheda: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (ref.current?.open) return;
    ref.current?.showModal();
    // Invio conferma subito, ma non uno spostamento da cui non si torna indietro
    ref.current?.querySelector<HTMLElement>(`.mdf .btn:${conclusa(verso) ? "first" : "last"}-child`)?.focus();
  }, [verso]);
  const blocco = bloccoFase(s.fase, verso, collegati);
  const validi = collegati.filter((p) => !p.archiviato);
  const inviati = validi.filter((p) => p.stato === "Inviato").map((p) => p.codice);
  const note = [
    verso === "vinta" && !validi.length && "Non c'è un preventivo collegato: la vendita si chiude senza.",
    verso === "persa" && inviati.length === 1 && `${inviati[0]} resta «Inviato»: se non serve più, archivialo.`,
    verso === "persa" && inviati.length > 1 && `${inviati.join(", ")} restano «Inviati»: se non servono più, archiviali.`,
    conclusa(verso) && `«${nomeFase(verso)}» è definitiva: dopo, la fase non si cambia più.`,
  ].filter(Boolean);
  return (
    <dialog ref={ref} className="md stretta" aria-label="Sposta trattativa" onClose={chiudi} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div className="mdh">
        <h2>
          {blocco ? "Non si può ancora spostare" : `Spostare in «${nomeFase(verso)}»?`}
          <small>
            {s.cliente} · {s.titolo}
          </small>
        </h2>
        <button type="button" className="x" aria-label="Chiudi" onClick={() => ref.current?.close()}>
          ×
        </button>
      </div>
      <div className="mdb">
        <dl className="dati">
          <dt>Fase</dt>
          <dd>
            {nomeFase(s.fase)} → <b>{nomeFase(verso)}</b>
          </dd>
          <dt>{collegati.length > 1 ? "Preventivi" : "Preventivo"}</dt>
          <dd>{collegati.length ? <Codici preventivi={collegati} /> : "Nessuno collegato"}</dd>
        </dl>
        {blocco ? (
          <div className="alert a-amb" role="alert" style={{ margin: "14px 0 0" }}>
            {blocco}
          </div>
        ) : (
          note.length > 0 && (
            <p className="small mut" style={{ margin: "14px 0 0" }}>
              {note.join(" ")}
            </p>
          )
        )}
      </div>
      <div className="mdf">
        <button type="button" className="btn" onClick={() => ref.current?.close()}>
          {blocco ? "Chiudi" : "Annulla"}
        </button>
        {!blocco ? (
          <button type="button" className={`btn ${verso === "vinta" ? "ok" : verso === "persa" ? "dang" : "pri"}`} onClick={conferma}>
            Sposta
          </button>
        ) : validi.length === 1 ? (
          <Link className="btn pri" href={`/preventivi/${validi[0].codice}`}>
            Apri {validi[0].codice}
          </Link>
        ) : (
          <button type="button" className="btn pri" onClick={apriScheda}>
            Apri la trattativa
          </button>
        )}
      </div>
    </dialog>
  );
}

/** Un clic in qualsiasi punto della scheda vale come sul suo titolo; dentro la finestra aperta no. */
const apri = (e: MouseEvent<HTMLElement>) => {
  if (!(e.target as Element).closest("button, dialog")) e.currentTarget.querySelector<HTMLButtonElement>("button.apri")?.click();
};
const schedaSullaLavagna = (id: number) => document.getElementById(`trattativa-${id}`);
const apriFinestra = (id: number) => schedaSullaLavagna(id)?.querySelector<HTMLButtonElement>("button.apri")?.click();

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

type PropsKanban = {
  schede: Scheda[];
  clienti: ClienteScelto[];
  preventivi: Collegabile[];
  modelli: ModelloSalvato[];
  responsabili: { id: number; nome: string }[];
  puoAssegnare: boolean;
  decide: boolean;
  /** Trattativa da aprire subito, arrivando dal suo preventivo. */
  daAprire?: number;
};

export function Kanban({ schede, clienti, preventivi, modelli, responsabili, puoAssegnare, decide, daAprire }: PropsKanban) {
  const [filtro, setFiltro] = useState("");
  const persone = Array.from(new Map(schede.map((s) => [s.responsabileId, { id: s.responsabileId, nome: s.responsabile.nome }])).values()).sort((a, b) => a.nome.localeCompare(b.nome));
  const router = useRouter();
  const [, avvia] = useTransition();
  const [sopra, setSopra] = useState<string | null>(null);
  const [mossa, setMossa] = useState<{ id: number; fase: string } | null>(null);
  const collegati = (s: Scheda) => preventivi.filter((p) => p.trattativaId === s.id);
  useEffect(() => {
    const scheda = daAprire && schedaSullaLavagna(daAprire);
    if (!scheda || scheda.querySelector("dialog[open]")) return;
    scheda.scrollIntoView({ block: "center" });
    apriFinestra(daAprire);
  }, [daAprire]);
  // la scheda si sposta subito; se il server rifiuta, torna da sola al suo posto
  const [viste, sposta] = useOptimistic(schede, (s, m: { id: number; fase: string }) => s.map((x) => (x.id === m.id ? { ...x, fase: m.fase } : x)));

  const chiedi = (id: number, fase: string) => {
    const scheda = viste.find((s) => s.id === id);
    if (!scheda || scheda.fase === fase) return;
    if (!scheda.modificabile) mostra({ ok: false, messaggio: "Modifica non autorizzata." });
    else setMossa({ id, fase });
  };

  const cambia = (scheda: Scheda, fase: string) => {
    const { id } = scheda;
    setMossa(null);
    avvia(async () => {
      sposta({ id, fase });
      const esito = await spostaTrattativa(componi({ id, fase, aggiornatoIl: scheda.aggiornatoIl, cambiati: "fase" })).catch(() => ({ ok: false, messaggio: "Connessione interrotta. Controlla la rete e riprova." }));
      mostra(esito);
      if (esito.ok) router.refresh();
    });
  };

  const spostata = mossa && viste.find((s) => s.id === mossa.id);

  return (
    <>
    {mossa && spostata && (
      <ConfermaSpostamento
        s={spostata}
        collegati={collegati(spostata)}
        verso={mossa.fase}
        chiudi={() => setMossa(null)}
        conferma={() => cambia(spostata, mossa.fase)}
        apriScheda={() => {
          setMossa(null);
          apriFinestra(spostata.id);
        }}
      />
    )}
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
              if (id) chiedi(id, f.id);
            }}
          >
            <div className="row" style={{ marginBottom: 8 }}>
              <b>{f.nome}</b>
              <span className="sp" />
              <span className="small mut">{qui.length}</span>
            </div>
            {qui.map((s) => {
              const suoi = collegati(s);
              // scadenza passata e trattativa ancora aperta: va ripresa in mano
              const scaduta = !!s.entro && s.entro < oggi() && !conclusa(s.fase);
              return (
              <div key={s.id} id={`trattativa-${s.id}`} className={`kc ${s.modificabile ? "clic" : ""}`} onClick={apri} draggable={s.modificabile && FASI.some((f) => f.id !== s.fase && transizioneTrattativaConsentita(s.fase, f.id))} onDragStart={(e) => {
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
                      <>
                      {!conclusa(s.fase) && <CreaPreventivo s={s} modelli={modelli} />}
                      <div className="mdp">
                        <Avatar persona={s.responsabile} />
                        <div>
                          <b>{s.responsabile.nome}</b>
                          <div className="small mut">Responsabile · {NOME_RUOLO[s.responsabile.ruolo]}</div>
                        </div>
                        <span className="sp" />
                        {puoAssegnare && <CambiaResponsabile s={s} responsabili={responsabili} />}
                      </div>
                      </>
                    }
                    azioni={
                      <>
                        <Archivia tipo="Trattativa" id={s.id} nome={`la trattativa «${s.titolo}»`} />
                        {!s.inAttesa && <Elimina tipo="Trattativa" id={s.id} nome={`la trattativa «${s.titolo}»`} decide={decide} />}
                      </>
                    }
                  >
                    {s.inAttesa && <EliminazioneInAttesa style={{ marginBottom: 16 }} />}
                    {/* il cliente attuale resta tra le scelte anche se nel frattempo è stato archiviato */}
                    <CampiTrattativa clienti={clienti.some((c) => c.id === s.clienteId) ? clienti : [{ id: s.clienteId, nome: s.cliente }, ...clienti]} preventivi={preventivi} valori={s} />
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
                {suoi.length > 0 && (
                  <div className="small" style={{ display: "grid", gap: 4, marginTop: 6 }}>
                    <Codici preventivi={suoi} />
                  </div>
                )}
                <div className="small" style={{ marginTop: 6 }}>Responsabile: {s.responsabile.nome}</div>
                {s.prossimaAzione && (
                  <div className={`small ${scaduta ? "scaduta" : "mut"}`} style={{ marginTop: 6 }}>
                    → {s.prossimaAzione}
                    {s.entro && ` (entro ${giorno(s.entro)})`}
                    {scaduta && " · scaduta"}
                  </div>
                )}
                {!s.modificabile && <div className="small mut" style={{ marginTop: 6 }}>Sola consultazione</div>}
                {s.inAttesa && <EliminazioneInAttesa style={{ marginTop: 8 }} />}
              </div>
              );
            })}
          </section>
        );
      })}
    </div>
    </>
  );
}
