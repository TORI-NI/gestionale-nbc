'use client';
/* Gestionale › Lavora con noi: candidature arrivate dal sito e posizioni pubblicate (amministratore e amministrazione) */
import { useEffect, useState } from 'react';
import { UI, commit } from '@/lib/store';
import { Tag, Kpi, Btn, Sp, Crumb, Inp, Sel, Tabs, Modal, vals } from './ui';
import { toast, openModal, closeM } from './actions';

const STATI = ['Nuova', 'In valutazione', 'Colloquio', 'Assunta', 'Scartata'];
const COL = { Nuova: 'amb', 'In valutazione': 'blu', Colloquio: 'vio', Assunta: 'grn', Scartata: 'gry' };
const quando = q => new Date(q).toLocaleString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const api = async (url, method = 'GET', body) => {
  const r = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'Operazione non riuscita');
  return j;
};

export function Lavoro() {
  const tb = UI.tabL || 'cand';
  const [cand, setCand] = useState(null), [pos, setPos] = useState(null), [f, setF] = useState('Aperte'), [n, setN] = useState(0);
  const ricarica = () => setN(x => x + 1);
  useEffect(() => {
    api('/api/lavoro/candidature').then(j => setCand(j.candidature)).catch(e => { setCand([]); toast(e.message); });
    api('/api/lavoro/posizioni?tutte=1').then(j => setPos(j.posizioni)).catch(() => setPos([]));
  }, [n]);
  const pick = t => { UI.tabL = t; commit({ save: false }); };
  const c = cand || [], aperte = c.filter(x => !['Assunta', 'Scartata'].includes(x.stato));
  const lista = f === 'Aperte' ? aperte : f === 'Tutte' ? c : c.filter(x => x.stato === f);

  return <>
    <Crumb>Amministrazione › Lavora con noi</Crumb>
    <div className="hrow"><h1>Lavora con noi</h1><span className="small mut">Candidature dal sito e posizioni pubblicate</span><Sp />
      <Btn onClick={() => window.open('/#lavora', '_blank')}>Vedi la pagina pubblica</Btn>
      <Btn cls="pri" id="btn-nuova-pos" onClick={() => openModal(PosM, { onDone: ricarica })}>+ Nuova posizione</Btn></div>
    <div className="grid g4" style={{ marginBottom: 14 }}>
      <Kpi lab="Candidature nuove" val={c.filter(x => x.stato === 'Nuova').length} sub="da leggere" icon="lavoro" col="amb" />
      <Kpi lab="In selezione" val={c.filter(x => ['In valutazione', 'Colloquio'].includes(x.stato)).length} sub="valutazione o colloquio" icon="clienti" col="blu" />
      <Kpi lab="Posizioni aperte" val={(pos || []).filter(p => p.attiva).length} sub={`${(pos || []).length} in totale`} icon="preventivi" col="vio" />
      <Kpi lab="Assunzioni" val={c.filter(x => x.stato === 'Assunta').length} sub="da candidature del sito" icon="registro" col="grn" />
    </div>
    <Tabs items={[['cand', `Candidature (${aperte.length})`], ['pos', 'Posizioni pubblicate']]} cur={tb} onPick={pick} idp="tabl-" />
    {tb === 'cand' ? <>
      <Tabs items={['Aperte', ...STATI, 'Tutte'].map(x => [x, x])} cur={f} onPick={setF} style={{ marginBottom: 10 }} />
      <div className="card p0"><table className="stack"><thead><tr><th>Ricevuta</th><th>Candidato</th><th>Posizione</th><th>Città</th><th>Stato</th></tr></thead><tbody>
        {cand === null ? <tr><td colSpan="5" className="empty">Caricamento…</td></tr>
          : lista.length ? lista.map(x => <tr key={x.id} className="click" onClick={() => openModal(CandM, { c: x, onDone: ricarica })}>
            <td>{quando(x.q)}<div className="small mut">{x.id}</div></td><td><b>{x.nome}</b><div className="small mut">{x.email}</div></td><td>{x.posT}</td><td>{x.citta || '—'}</td><td><Tag t={x.stato} c={COL[x.stato] || 'gry'} /></td></tr>)
            : <tr><td colSpan="5" className="empty">Nessuna candidatura in questo elenco.</td></tr>}
      </tbody></table></div></>
      : <div className="card p0"><table className="stack"><thead><tr><th>Posizione</th><th>Sede</th><th>Contratto</th><th>Candidature</th><th>Sul sito</th><th /></tr></thead><tbody>
        {(pos || []).map(p => <tr key={p.id}><td><b>{p.titolo}</b></td><td>{p.sede}</td><td>{p.tipo}</td><td>{c.filter(x => x.pos === p.id).length}</td>
          <td>{p.attiva ? <Tag t="Pubblicata" c="grn" /> : <Tag t="Chiusa" c="gry" />}</td>
          <td className="n"><Btn cls="sm" onClick={() => openModal(PosM, { p, onDone: ricarica })}>Modifica</Btn> <Btn cls="sm" onClick={async () => { try { await api('/api/lavoro/posizioni', 'POST', { ...p, attiva: !p.attiva }); toast(p.attiva ? 'Posizione tolta dal sito' : 'Posizione pubblicata sul sito'); ricarica(); } catch (e) { toast(e.message); } }}>{p.attiva ? 'Chiudi' : 'Riapri'}</Btn></td></tr>)}
        {pos && !pos.length && <tr><td colSpan="6" className="empty">Nessuna posizione: creane una con «Nuova posizione».</td></tr>}
      </tbody></table></div>}
  </>;
}

function CandM({ c, onDone }) {
  const salva = async e => {
    const v = vals(e);
    try { await api('/api/lavoro/candidature', 'PATCH', { id: c.id, stato: v.stato, note: v.note }); toast(`${c.nome}: ${v.stato}`); closeM(); onDone(); } catch (err) { toast(err.message); }
  };
  return <Modal title={`Candidatura ${c.id}`} onSubmit={salva} foot={<><Btn onClick={closeM}>Chiudi</Btn><button type="submit" className="btn pri" id="btn-salva-cand">Salva</button></>}>
    <div className="row" style={{ marginBottom: 8 }}><b style={{ fontSize: 16 }}>{c.nome}</b><Tag t={c.stato} c={COL[c.stato] || 'gry'} /></div>
    <div className="small mut" style={{ marginBottom: 10 }}>Ricevuta il {quando(c.q)} · {c.posT}</div>
    <div className="grid g2" style={{ marginBottom: 10 }}>
      <div><div className="small mut">Email</div><a href={'mailto:' + c.email}>{c.email}</a></div>
      <div><div className="small mut">Telefono</div>{c.tel || '—'}</div>
      <div><div className="small mut">Città</div>{c.citta || '—'}</div>
      <div><div className="small mut">Curriculum / profilo</div>{c.link ? <a href={c.link} target="_blank" rel="noopener noreferrer nofollow">Apri il link</a> : '—'}</div>
    </div>
    {c.msg && <div className="alert a-blu" style={{ whiteSpace: 'pre-wrap' }}>{c.msg}</div>}
    <div className="grid g2"><Sel l="Stato" name="stato" opts={STATI} cur={c.stato} /></div>
    <div className="f" style={{ marginTop: 10 }}><label htmlFor="note">Note interne (non visibili al candidato)</label><textarea className="in" id="note" name="note" defaultValue={c.note || ''} maxLength={1000} /></div>
  </Modal>;
}

function PosM({ p, onDone }) {
  const salva = async e => {
    const v = vals(e);
    try {
      await api('/api/lavoro/posizioni', 'POST', { id: p?.id, titolo: v.titolo, sede: v.sede, tipo: v.tipo, descrizione: v.descrizione, requisiti: String(v.requisiti || '').split('\n'), attiva: v.attiva === 'on', ordine: p?.ordine });
      toast(p ? 'Posizione aggiornata' : 'Posizione pubblicata sul sito'); closeM(); onDone();
    } catch (err) { toast(err.message); }
  };
  return <Modal title={p ? 'Modifica posizione' : 'Nuova posizione'} onSubmit={salva} foot={<><Btn onClick={closeM}>Annulla</Btn><button type="submit" className="btn pri" id="btn-salva-pos">Salva</button></>}>
    <div className="grid g2">
      <Inp l="Titolo *" name="titolo" v={p?.titolo} required maxLength={120} />
      <Sel l="Sede" name="sede" opts={['Centrale · Firenze', 'Sede 1 · Pistoia', 'Sede 2 · Prato', 'Sede 3 · Campi Bisenzio', 'Più sedi']} cur={p?.sede} />
      <Sel l="Contratto" name="tipo" opts={['Tempo pieno', 'Part time', 'Stage 6 mesi', 'Apprendistato', 'Collaborazione']} cur={p?.tipo} />
    </div>
    <div className="f" style={{ marginTop: 10 }}><label htmlFor="descrizione">Descrizione</label><textarea className="in" id="descrizione" name="descrizione" defaultValue={p?.descrizione || ''} maxLength={1500} /></div>
    <div className="f" style={{ marginTop: 10 }}><label htmlFor="requisiti">Requisiti (uno per riga)</label><textarea className="in" id="requisiti" name="requisiti" style={{ height: 90 }} defaultValue={(p?.requisiti || []).join('\n')} /></div>
    <label className="row small" style={{ marginTop: 10 }}><input type="checkbox" name="attiva" defaultChecked={p ? p.attiva : true} /> Pubblicata sul sito</label>
  </Modal>;
}
