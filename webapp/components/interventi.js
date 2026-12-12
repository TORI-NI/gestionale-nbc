'use client';
/* Gestionale › Interventi e assistenza: richieste dal sito o dal telefono, tecnico, data, ore lavorate e stato */
import { useEffect, useState } from 'react';
import { UI, commit } from '@/lib/store';
import { USERS, SEDI } from '@/lib/core';
import { Tag, Kpi, Btn, Sp, Crumb, Inp, Sel, Tabs, Modal, vals } from './ui';
import { toast, openModal, closeM } from './actions';

const STATI = ['Richiesto', 'Pianificato', 'In corso', 'In attesa di ricambi', 'Completato', 'Chiuso'];
const TIPI = ['Riparazione PC o portatile', 'Installazione software', 'Montaggio o upgrade componenti', 'PC desktop su misura', 'Rete, stampanti e periferiche', 'Supporto interno (PC o rete dell\'azienda)', 'Altro'];
const LUOGHI = ['Porto il dispositivo in laboratorio', 'Intervento presso la mia sede', 'Sede NB Computers (interno)'];
const COL = { Richiesto: 'amb', Pianificato: 'blu', 'In corso': 'vio', 'In attesa di ricambi': 'red', Completato: 'grn', Chiuso: 'gry' };
const APERTI = ['Richiesto', 'Pianificato', 'In corso', 'In attesa di ricambi'];
const quando = q => new Date(q).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const giorno = d => d ? new Date(d).toLocaleDateString('it-IT') : '—';
const tecnici = () => USERS.filter(u => ['tec', 'admin'].includes(u.r));
const nome = id => USERS.find(u => u.id === id)?.n || '—';
const oreTot = r => r.ore.reduce((a, x) => a + Number(x[2] || 0), 0);
const api = async (url, method = 'GET', body) => {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Operazione non riuscita');
  return j;
};

export function Interventi() {
  const f = UI.fI || 'Aperti';
  const [list, setList] = useState(null), [n, setN] = useState(0);
  const ricarica = () => setN(x => x + 1);
  useEffect(() => { api('/api/assistenza').then(j => setList(j.richieste)).catch(e => { setList([]); toast(e.message); }); }, [n]);
  useEffect(() => { if (UI.apriNuovoInt) { UI.apriNuovoInt = false; openModal(NuovoM, { onDone: ricarica }); } }, []);
  const L = list || [], mio = UI.me;
  const vis = L.filter(r => f === 'Tutti' || (f === 'Aperti' ? APERTI.includes(r.stato) : f === 'Miei' ? r.tec === mio && APERTI.includes(r.stato) : r.stato === f));
  const pick = x => { UI.fI = x; commit({ save: false }); };
  return <>
    <Crumb>Ordine e magazzino › Interventi e assistenza</Crumb>
    <div className="hrow"><h1>Interventi e assistenza</h1><span className="small mut">Richieste dei clienti (banco, telefono, email, in futuro sito vetrina) e supporto interno</span><Sp />
      <Btn cls="pri" id="btn-nuovo-int" onClick={() => openModal(NuovoM, { onDone: ricarica })}>+ Nuovo intervento</Btn></div>
    <div className="grid g4" style={{ marginBottom: 14 }}>
      <Kpi lab="Da assegnare" val={L.filter(r => r.stato === 'Richiesto').length} sub="richieste nuove" icon="assistenza" col="amb" />
      <Kpi lab="In lavorazione" val={L.filter(r => ['Pianificato', 'In corso', 'In attesa di ricambi'].includes(r.stato)).length} sub="pianificati o in corso" icon="calendario" col="blu" />
      <Kpi lab="Completati" val={L.filter(r => ['Completato', 'Chiuso'].includes(r.stato)).length} sub="totale" icon="registro" col="grn" />
      <Kpi lab="Ore registrate" val={L.reduce((a, r) => a + oreTot(r), 0).toLocaleString('it-IT')} sub="su tutti gli interventi" icon="assemblaggio" col="vio" />
    </div>
    <Tabs items={[['Aperti', 'Aperti'], ['Miei', 'Assegnati a me'], ...STATI.map(s => [s, s]), ['Tutti', 'Tutti']]} cur={f} onPick={pick} idp="tabi-" />
    <div className="card p0"><table className="stack"><thead><tr><th>Pratica</th><th>Richiedente</th><th>Intervento</th><th>Tecnico</th><th>Data</th><th className="n">Ore</th><th>Stato</th></tr></thead><tbody>
      {list === null ? <tr><td colSpan="7" className="empty">Caricamento…</td></tr>
        : vis.length ? vis.map(r => <tr key={r.codice} className="click" onClick={() => openModal(IntM, { r, onDone: ricarica })}>
          <td><b>{r.codice}</b><div className="small mut">{quando(r.q)} · {r.origine}</div></td>
          <td>{r.nome}<div className="small mut">{r.azienda || r.email}</div></td>
          <td>{r.tipo}<div className="small mut">{r.disp || '—'} · {r.luogo.startsWith('Porto') ? 'laboratorio ' + r.sede : 'presso il cliente'}</div></td>
          <td>{r.tec ? nome(r.tec) : <span className="mut">da assegnare</span>}</td><td>{giorno(r.data)}</td><td className="n">{oreTot(r) || '—'}</td>
          <td><Tag t={r.stato} c={COL[r.stato] || 'gry'} /></td></tr>)
          : <tr><td colSpan="7" className="empty">Nessun intervento in questo elenco.</td></tr>}
    </tbody></table></div>
  </>;
}

function IntM({ r, onDone }) {
  const salva = async e => {
    const v = vals(e);
    const body = { codice: r.codice, stato: v.stato, tec: v.tec, data: v.data, notaCli: v.notaCli, noteInt: v.noteInt };
    if (Number(v.ore) > 0) body.ore = { tec: v.oreTec || v.tec || UI.me, ore: v.ore, att: v.att };
    try { await api('/api/assistenza', 'PATCH', body); toast(`${r.codice}: ${v.stato}`); closeM(); onDone(); } catch (err) { toast(err.message); }
  };
  const tec = tecnici();
  return <Modal title={`Intervento ${r.codice}`} wide onSubmit={salva} foot={<><Btn onClick={closeM}>Chiudi</Btn><button type="submit" className="btn pri" id="btn-salva-int">Salva</button></>}>
    <div className="row" style={{ marginBottom: 8 }}><b style={{ fontSize: 16 }}>{r.tipo}</b><Tag t={r.stato} c={COL[r.stato] || 'gry'} /><Sp /><span className="small mut">Aperta il {quando(r.q)} · origine {r.origine}</span></div>
    <div className="grid g4" style={{ marginBottom: 10 }}>
      <div><div className="small mut">Richiedente</div>{r.nome}{r.azienda && <div className="small">{r.azienda}</div>}</div>
      <div><div className="small mut">Contatti</div><a href={'mailto:' + r.email}>{r.email}</a><div className="small">{r.tel || '—'}</div></div>
      <div><div className="small mut">Dispositivo</div>{r.disp || '—'}{r.seriale && <div className="small">{r.seriale}</div>}</div>
      <div><div className="small mut">Dove</div>{r.luogo.startsWith('Porto') ? `Laboratorio · ${r.sede}` : 'Presso il cliente'}</div>
    </div>
    <div className="alert a-blu" style={{ whiteSpace: 'pre-wrap' }}>{r.descr}</div>
    <div className="grid g3">
      <Sel l="Stato" name="stato" opts={STATI} cur={r.stato} />
      <Sel l="Tecnico" name="tec" opts={[['', 'Da assegnare'], ...tec.map(u => [u.id, u.n])]} cur={r.tec} />
      <Inp l="Data pianificata" name="data" t="date" v={r.data} />
    </div>
    <div className="grid g2" style={{ marginTop: 10 }}>
      <div className="f"><label htmlFor="notaCli">Messaggio per il cliente (da comunicare via email o telefono)</label><textarea className="in" id="notaCli" name="notaCli" defaultValue={r.notaCli} maxLength={500} /></div>
      <div className="f"><label htmlFor="noteInt">Note interne</label><textarea className="in" id="noteInt" name="noteInt" defaultValue={r.noteInt} maxLength={1000} /></div>
    </div>
    <h2 style={{ marginTop: 14 }}>Ore lavorate · totale {oreTot(r).toLocaleString('it-IT')} h</h2>
    {r.ore.length > 0 && <table style={{ marginBottom: 8 }}><thead><tr><th>Quando</th><th>Tecnico</th><th className="n">Ore</th><th>Attività</th></tr></thead><tbody>{r.ore.map((o, i) => <tr key={i}><td>{quando(o[0])}</td><td>{nome(o[1])}</td><td className="n">{o[2]}</td><td>{o[3]}</td></tr>)}</tbody></table>}
    <div className="grid g4" style={{ alignItems: 'end' }}>
      <Sel l="Tecnico" name="oreTec" opts={tec.map(u => [u.id, u.n])} cur={r.tec || tec.find(u => u.id === UI.me)?.id} />
      <Inp l="Ore da aggiungere" name="ore" t="number" min="0" max="24" step="0.25" placeholder="es. 1,5" />
      <div style={{ gridColumn: 'span 2' }}><Inp l="Attività svolta" name="att" maxLength={200} /></div>
    </div>
    <h2 style={{ marginTop: 14 }}>Storico</h2>
    <div className="tl">{[...r.ev].reverse().map((x, i) => <div key={i}><b className="small">{x[1]}</b> <span className="small mut">{quando(x[0])}</span><div className="small">{x[2]}</div></div>)}</div>
  </Modal>;
}

function NuovoM({ onDone }) {
  const salva = async e => {
    const v = vals(e);
    try { const j = await api('/api/assistenza', 'POST', v); toast(`Intervento ${j.ok} aperto`); closeM(); onDone(); } catch (err) { toast(err.message); }
  };
  return <Modal title="Nuovo intervento" wide onSubmit={salva} foot={<><Btn onClick={closeM}>Annulla</Btn><button type="submit" className="btn pri" id="btn-crea-int">Apri intervento</button></>}>
    <div className="grid g3">
      <Inp l="Nome e cognome *" name="nome" maxLength={120} />
      <Inp l="Email *" name="email" t="email" maxLength={160} />
      <Inp l="Telefono" name="tel" maxLength={40} />
      <Inp l="Azienda" name="azienda" maxLength={120} />
      <Sel l="Tipo" name="tipo" opts={TIPI} />
      <Inp l="Dispositivo" name="disp" maxLength={160} />
      <Inp l="Seriale" name="seriale" maxLength={80} />
      <Sel l="Dove" name="luogo" opts={LUOGHI} />
      <Sel l="Sede" name="sede" opts={SEDI} />
      <Sel l="Ricevuta da" name="origine" opts={['Banco', 'Telefono', 'Email', 'Interna']} />
    </div>
    <div className="f" style={{ marginTop: 10 }}><label htmlFor="descr">Descrizione *</label><textarea className="in" id="descr" name="descr" maxLength={3000} /></div>
  </Modal>;
}
