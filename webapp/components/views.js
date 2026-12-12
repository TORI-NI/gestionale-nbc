'use client';
/* Le sezioni del gestionale (una funzione per vista), fedeli a index-8.html */
import { useState, useEffect } from 'react';
import { S, UI, commit } from '@/lib/store';
import {
  U, ME, R, CL, IT, can, eur, eur0, fmt, day, iso, hhmm, clk, pad, ROLES, USERS,
  SEDI, LISTINI, NAV, CORRIERI, MODI, MULTI, SST, SEXC, FASI, OSTEP, TIPI_ART, MODS, TRK, COSTI,
  totals, motivi, fabbisogno, pronto, recurring, price, unitCost, libero, riservato, transito,
  pivaOk, sdiOk, mailOk, cfOk, compl, statoCli, stTag, checks, trackLink,
} from '@/lib/core';
import { Ic, Tag, STag, Av, AvN, Kpi, Btn, Empty, Sp, Crumb, Ro, Box, Sw, Tabs, Ok, Stepper, ProdImg, Art, Portale } from './ui';
import { A, go, ChatBox, comm } from './actions';
import { Lavoro } from './lavoro';
import { Interventi } from './interventi';
import { SitoVetrina } from './sitovetrina';

const set = (k, v) => { UI[k] = v; commit({ save: false }); };
const back = v => <Btn cls="sm" onClick={() => go(v)}>←</Btn>;
const H2pad = ({ children, right }) => <div className={right ? 'row' : undefined} style={{ padding: '12px 14px 0' }}><h2>{children}</h2>{right}</div>;
const ART = { 'Appuntamento': '#3b82c4', 'Installazione': '#2e9d5b', 'Consegna': '#e8a33d', 'Richiamo': '#7a4cc2' };

/* ---------- panoramica ---------- */
function Dash() {
  const r = R(), pv = S.preventivi, ord = S.ordini.filter(o => o.id !== 'OC-399'), oggi = clk();
  const appr = pv.filter(p => p.stato === 'In approvazione'), bloc = S.avvisi.filter(a => a.blocco && !a.chiuso), mine = S.avvisi.filter(a => a.to === UI.me && !a.letto);
  const tot = pv.filter(p => p.stato === 'Accettato').reduce((a, p) => a + totals(p).one, 0);
  const scad = S.stampanti.filter(p => p.scad && (new Date(p.scad) - oggi) / 864e5 < 75);
  const att = [];
  if (appr.length && r === 'admin') att.push(['amb', `${appr.length} preventivo da approvare`, 'preventivi']);
  S.richieste.filter(x => x.stato === 'Da validare').forEach(x => att.push(['vio', `Richiesta dal sito da validare: ${CL(x.cli).nome}`, 'richieste']));
  S.trattative.filter(t => t.ferma).forEach(t => att.push(['amb', `Trattativa ferma da oltre 7 giorni: ${CL(t.cli).nome}`, 'trattative']));
  S.clienti.filter(c => !c.disatt && c.tipo === 'Azienda' && !c.sdi && !c.pec).forEach(c => att.push(['red', `${c.nome}: manca codice SDI o PEC`, 'clienti', c.id]));
  S.sped.filter(s => SEXC.includes(s.stato)).forEach(s => att.push(['red', `Spedizione ${s.id} (${s.corr}): ${s.stato}`, 'spedizioni', s.id]));
  S.sped.filter(s => s.pend).forEach(s => att.push(['amb', `${s.id}: aggiornamento del corriere in attesa (correzione manuale protetta)`, 'spedizioni', s.id]));
  const poA = S.po.filter(p => p.stato !== 'Ricevuto').length; if (poA && ['admin', 'log', 'mag'].includes(r)) att.push(['blu', `${poA} arrivi dai fornitori da ricevere e smistare`, 'magazzini']);
  bloc.forEach(b => att.push(['red', b.t, 'assemblaggio']));
  scad.forEach(p => att.push(['amb', `Contratto ${p.prop.toLowerCase()} in scadenza: ${p.n} (${p.gest}, ${day(p.scad)})`, 'impostazioni']));
  const nd = S.docs.filter(d => d.stato === 'Da trasmettere').length; if (nd && ['admin', 'amm'].includes(r)) att.push(['blu', `${nd} preventivi accettati da trasmettere al commercialista`, 'fatturazione']);
  const fasiV = FASI.map(f => [f[1], S.trattative.filter(t => t.fase === f[0]).reduce((a, t) => a + t.val, 0), S.trattative.filter(t => t.fase === f[0]).length]), mx = Math.max(1, ...fasiV.map(x => x[1]));
  const codes = Object.keys(S.stock);
  const sediV = SEDI.map(s => [s, codes.reduce((a, c) => a + Math.max(0, libero(c, s)), 0), codes.reduce((a, c) => a + riservato(c, s), 0)]), mx2 = Math.max(1, ...sediV.map(x => x[1] + x[2]));
  const spSt = [['In viaggio', S.sped.filter(s => ['Affidato al corriere', 'In transito', 'In consegna'].includes(s.stato)).length, '#3b82c4'], ['Consegnate', S.sped.filter(s => s.stato === 'Consegnato').length, '#2e9d5b'], ['Eccezioni', S.sped.filter(s => SEXC.includes(s.stato)).length, '#d64545'], ['In preparazione', S.sped.filter(s => SST.indexOf(s.stato) > -1 && SST.indexOf(s.stato) < 4).length, '#9aa7b8']];
  const spT = Math.max(1, spSt.reduce((a, x) => a + x[1], 0)); let acc = 0;
  return <>
    <div className="hero"><div className="art"><Art /></div><div style={{ flex: 1, minWidth: 220, position: 'relative' }}><h1>Buongiorno, {ME().n}</h1><p>{ROLES[r]} · {day(oggi)} · {att.length ? att.length + ' cose richiedono attenzione' : 'tutto in ordine'}</p></div>
      <Btn onClick={() => A.tour()}><Ic k="play" /> Avvia la demo guidata</Btn><Btn id="btn-reset" onClick={A.reset}>Ripristina demo</Btn></div>
    <div className="grid g4" style={{ marginBottom: 14 }}>
      <Kpi lab="Richieste aperte" val={S.richieste.filter(x => !['Convertita', 'Chiusa', 'Scartata'].includes(x.stato)).length} sub={S.richieste.filter(x => x.stato === 'Da validare').length + ' dal sito da validare'} icon="richieste" col="vio" />
      <Kpi lab="Preventivi in corso" val={pv.filter(p => !['Accettato', 'Rifiutato'].includes(p.stato)).length} sub={appr.length + ' in approvazione'} icon="preventivi" col="amb" />
      <Kpi lab="Ordini dei clienti aperti" val={ord.filter(o => !['Spedito', 'Consegnato'].includes(o.stato)).length} sub={ord.filter(o => o.as?.stato === 'In attesa pezzi').length + ' in attesa di pezzi'} icon="ordini" col="blu" />
      <Kpi lab="Venduto (una tantum)" val={eur0(tot)} sub={pv.filter(p => p.stato === 'Accettato').length + ' preventivi accettati'} icon="euro" col="grn" /></div>
    <div className="grid g3" style={{ marginBottom: 14 }}>
      <div className="card"><h2>Trattative per fase</h2>{fasiV.map(x => <div className="hbar" key={x[0]}><span>{x[0]} <span className="mut">({x[2]})</span></span><div className="bar"><b style={{ width: x[1] / mx * 100 + '%' }} /></div><span className="n">{eur0(x[1])}</span></div>)}</div>
      <div className="card"><h2>Pezzi nei magazzini</h2>{sediV.map(x => <div className="hbar" key={x[0]}><span>{x[0]}</span><div className="bar" style={{ display: 'flex' }}><b style={{ width: x[1] / mx2 * 100 + '%' }} /><b style={{ width: x[2] / mx2 * 100 + '%', background: '#e8a33d' }} /></div><span className="n">{x[1]} · <span style={{ color: '#c27c0e' }}>{x[2]}</span></span></div>)}
        <div className="small mut" style={{ marginTop: 6 }}><b style={{ color: 'var(--acc)' }}>■</b> liberi &nbsp; <b style={{ color: '#e8a33d' }}>■</b> riservati agli ordini</div></div>
      <div className="card"><h2>Spedizioni</h2><div className="row" style={{ flexWrap: 'nowrap' }}>
        <svg viewBox="0 0 42 42" width="118" height="118" role="img" aria-label="Spedizioni per stato">{spSt.map(x => { const v = x[1] / spT * 100, el = <circle key={x[0]} cx="21" cy="21" r="15.9" fill="none" stroke={x[2]} strokeWidth="5.5" strokeDasharray={`${v} ${100 - v}`} strokeDashoffset={25 - acc} />; acc += v; return el; })}<text x="21" y="23.5" textAnchor="middle" fontSize="8" fontWeight="700" fill="currentColor">{S.sped.length}</text></svg>
        <div className="small">{spSt.map(x => <div className="chk" key={x[0]}><b style={{ color: x[2] }}>●</b>{x[0]} <b>{x[1]}</b></div>)}</div></div>
        <Btn cls="sm" style={{ marginTop: 6 }} onClick={() => go('spedizioni')}>Apri il tracking</Btn></div></div>
    <div className="grid side2"><div className="card"><h2>Richiede attenzione</h2>{att.length ? att.map((a, i) => <div key={i} className={'alert a-' + a[0]} style={{ marginBottom: 8 }}><span style={{ flex: 1 }}>{a[1]}</span>{can(a[2]) && <Btn cls="sm" onClick={() => go(a[2], a[3] || null)}>Apri</Btn>}</div>) : <Empty>Niente in sospeso.</Empty>}</div>
      <div className="card"><h2>I tuoi avvisi</h2>{mine.length ? mine.slice(0, 6).map(a => <div className="chk" key={a.id}><span className="tag t-blu">Nuovo</span><span>{a.t}</span></div>) : <div className="mut small">Nessun avviso nuovo.</div>}
        <h2 style={{ marginTop: 14 }}>Oggi in calendario</h2>{S.appunt.filter(a => day(a.q) === day(oggi)).map((a, i) => <div className="chk small" key={i}><b>{hhmm(a.q)}</b> {a.titolo} <span className="mut">· {U(a.chi).n}</span></div>).concat([]).length ? S.appunt.filter(a => day(a.q) === day(oggi)).map((a, i) => <div className="chk small" key={i}><b>{hhmm(a.q)}</b> {a.titolo} <span className="mut">· {U(a.chi).n}</span></div>) : <div className="small mut">Niente oggi.</div>}
        <h2 style={{ marginTop: 14 }}>Percorso della demo</h2><div className="tl small">
          <div>Preventivo e sconto approvato<small>Commerciale · Amministratore</small></div><div>Il cliente conferma, l'accettazione viene registrata<small>Commerciale</small></div><div>Pezzi riservati, DDT e smistamento<small>Logistica · Magazzino</small></div><div>Assemblaggio e seriali<small>Tecnico</small></div><div>Spedizione tracciata e centralino AI<small>Logistica · Cliente</small></div><div>Dati al gestionale di fatturazione<small>Amministrazione</small></div></div></div></div>
  </>;
}

/* ---------- clienti ---------- */
function Clienti() {
  if (UI.sel) return <Cliente c={CL(UI.sel)} />;
  const f = UI.fC || 'Attivi', L = S.clienti.filter(c => f === 'Tutti' || (f === 'Attivi' ? !c.disatt : f === 'Disattivati' ? c.disatt : statoCli(c) === f));
  return <>
    <Crumb>Clienti</Crumb><div className="hrow"><h1>Clienti</h1><Tag t={S.clienti.filter(c => !c.disatt).length + ' schede attive'} c="gry" /><Sp />{['admin', 'comm', 'acc'].includes(R()) && <Btn cls="pri" onClick={A.nuovoCli}>+ Nuovo cliente</Btn>}</div>
    <Tabs items={['Attivi', 'Da completare', 'Da validare', 'Disattivati', 'Tutti'].map(x => [x, x])} cur={f} onPick={x => set('fC', x)} />
    <div className="card p0"><table className="stack"><thead><tr><th>Cliente</th><th>Codice</th><th>Tipo</th><th>Telefono</th><th>Listino</th><th>Responsabile</th><th>Stato</th></tr></thead><tbody>
      {L.length ? L.map(c => <tr key={c.id} className="click" onClick={() => go('clienti', c.id)}><td><b>{c.nome}</b><div className="small mut">{c.email}</div></td><td className="small">{c.cod}</td><td><Tag t={c.tipo} c={c.tipo === 'Azienda' ? 'vio' : 'blu'} /></td><td>{c.tel}</td><td>{c.listino}</td><td><AvN id={c.resp} /></td><td><STag s={statoCli(c)} /></td></tr>)
        : <tr><td colSpan="7" className="empty">Nessun cliente in questo filtro.</td></tr>}</tbody></table></div></>;
}
const Fld = ({ c, l, k, ph = '', bad = false }) => <div className="f"><label htmlFor={'f-' + k}>{l}</label><input key={c.id + k + (c[k] || '')} className={'in ' + (bad ? 'bad' : '')} defaultValue={c[k] || ''} placeholder={ph} id={'f-' + k} onBlur={e => A.setCli(k, e.target.value)} onKeyDown={e => e.key === 'Enter' && e.target.blur()} /></div>;
function Cliente({ c }) {
  const pv = S.preventivi.filter(p => p.cli === c.id), od = S.ordini.filter(o => o.cli === c.id), sp = S.sped.filter(s => s.cli === c.id), cp = compl(c), stc = statoCli(c);
  const tabs = [['dati', 'Dati generali'], ['fisc', 'Fatturazione'], ['ref', 'Referenti'], ['priv', 'Privacy e consensi'], ['com', 'Comunicazioni'], ['storia', 'Storico'], ['doc', 'Preventivi, ordini, spedizioni']];
  const st = S.trattative.find(t => t.cli === c.id && !['vinta', 'persa'].includes(t.fase));
  const [nota, setNota] = useState('');
  let body = null;
  if (UI.tab === 'dati') body = <div className="grid g3"><Fld c={c} l="Ragione sociale o nome *" k="nome" /><Fld c={c} l="Telefono *" k="tel" /><Fld c={c} l="Email *" k="email" /><Fld c={c} l={'Indirizzo' + (S.campi.ind ? ' *' : '')} k="ind" />
    <div className="f"><label>Listino</label><select className="in" value={c.listino} onChange={e => A.setCli('listino', e.target.value)}>{LISTINI.map(l => <option key={l}>{l}</option>)}</select></div>
    <div className="f"><label>Responsabile della pratica</label><select className="in" value={c.resp || ''} onChange={e => A.setCli('resp', e.target.value)}>{USERS.filter(u => ['admin', 'comm', 'acc', 'amm'].includes(u.r)).map(u => <option key={u.id} value={u.id}>{u.n} · {ROLES[u.r]}</option>)}</select></div>
    <Fld c={c} l="Canale *" k="canale" /><Box l="Codice cliente">{c.cod}</Box></div>;
  if (UI.tab === 'fisc') {
    const pv_ = c.piva ? pivaOk(c.piva) : null, sd = c.sdi ? sdiOk(c.sdi) : null, pc = c.pec ? mailOk(c.pec) : null, ck = [['Partita IVA (cifra di controllo)', pv_], ['Codice SDI di 7 caratteri', sd], ['PEC valida', pc]].filter(x => x[1] !== null);
    body = <>{!c.sdi && !c.pec && <div className="alert a-red">Per inviare i documenti al gestionale di fatturazione serve almeno il codice SDI o la PEC.</div>}
      <div className="grid g3"><Fld c={c} l={'Partita IVA' + (c.tipo === 'Azienda' ? ' *' : '')} k="piva" ph="11 cifre" bad={pv_ === false} /><Fld c={c} l="Codice fiscale" k="cf" bad={!!c.cf && !cfOk(c.cf)} /><Fld c={c} l="Codice destinatario SDI" k="sdi" ph="7 caratteri, es. DEMO002" bad={sd === false} /><Fld c={c} l="PEC" k="pec" ph="es. amministrazione@pec.it" bad={pc === false} /></div>
      <div className="small" style={{ marginTop: 10 }}>{ck.length ? ck.map(x => <Ok key={x[0]} ok={x[1]}>{x[0]}</Ok>) : <span className="mut">Compila i campi: il controllo è immediato.</span>}</div></>;
  }
  if (UI.tab === 'ref') body = <><div className="row" style={{ marginBottom: 10 }}><Sp /><Btn cls="sm pri" id="btn-nuovo-ref" onClick={A.nuovoRef}>+ Aggiungi referente</Btn></div>
    {c.ref.length ? <table><thead><tr><th>Nome</th><th>Ruolo</th><th>Telefono</th><th>Email</th></tr></thead><tbody>{c.ref.map((r, i) => <tr key={i}><td><b>{r[0]}</b></td><td>{r[1]}</td><td>{r[2]}</td><td>{r[3]}</td></tr>)}</tbody></table> : <Empty>Nessun referente: per i privati non serve.</Empty>}</>;
  if (UI.tab === 'priv') body = <><div className="row" style={{ marginBottom: 10 }}><span className="small mut">Ogni consenso è una riga nuova: lo storico non si perde mai.</span><Sp /><Btn cls="sm pri" onClick={A.nuovoCons}>+ Registra consenso</Btn></div>
    {(c.cons || []).length ? <table><thead><tr><th>Trattamento</th><th>Stato</th><th>Data</th><th>Modalità</th><th>Registrato da</th></tr></thead><tbody>{[...c.cons].reverse().map((x, i) => <tr key={i}><td>{x.tipo}</td><td><Tag t={x.stato} c={x.stato === 'Concesso' ? 'grn' : x.stato === 'Negato' ? 'red' : 'amb'} /></td><td>{day(x.q)}</td><td>{x.mod}</td><td>{x.chi}</td></tr>)}</tbody></table> : <Empty>Nessun consenso registrato.</Empty>}</>;
  if (UI.tab === 'com') body = <><div className="row" style={{ marginBottom: 10 }}><Btn cls="sm" onClick={() => A.msg('Email')}><Ic k="richieste" /> Email</Btn><Btn cls="sm" onClick={() => A.msg('WhatsApp')}><Ic k="wa" /> WhatsApp</Btn><Btn cls="sm" onClick={() => A.nuovoApp(c.id)}><Ic k="calendario" /> Appuntamento</Btn><Sp /><span className="small mut">Email, WhatsApp e Google Calendar sono integrazioni a pagamento</span></div>
    <div className="tl">{(c.com || []).length ? [...c.com].reverse().map((s, i) => <div key={i}><Tag t={s[1]} c={s[1] === 'WhatsApp' ? 'grn' : s[1] === 'Email' ? 'blu' : 'gry'} /> {s[2]}<small>{fmt(s[0])} · {s[3]}</small></div>) : <div>Nessuna comunicazione</div>}</div></>;
  if (UI.tab === 'storia') body = <><div className="row" style={{ marginBottom: 10 }}><input className="in" id="nota-txt" placeholder="Scrivi una nota, una chiamata, un accordo…" style={{ flex: 1 }} value={nota} onChange={e => setNota(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { A.addNota(nota); setNota(''); } }} /><Btn cls="pri" id="btn-nota" onClick={() => { A.addNota(nota); setNota(''); }}>Aggiungi</Btn></div>
    <div className="tl">{c.st.length ? [...c.st].reverse().map((s, i) => <div key={i}>{s[1]}<small>{fmt(s[0])} · {s[2]}</small></div>) : <div>Nessuna attività</div>}</div></>;
  if (UI.tab === 'doc') body = <><table><thead><tr><th>Documento</th><th>Stato</th><th className="n">Importo</th></tr></thead><tbody>
    {pv.map(p => <tr key={p.id} className="click" onClick={() => go('preventivi', p.id)}><td>Preventivo {p.id} · v{p.ver}</td><td><STag s={p.stato} /></td><td className="n">{eur(totals(p).one)}</td></tr>)}
    {od.map(o => <tr key={o.id} className="click" onClick={() => go('ordini', o.id)}><td>Ordine del cliente {o.id}</td><td><STag s={o.stato} /></td><td className="n">—</td></tr>)}
    {sp.map(s => <tr key={s.id} className="click" onClick={() => go('spedizioni', s.id)}><td>Spedizione {s.id} · {s.corr} {s.track}</td><td><STag s={s.stato} /></td><td className="n">—</td></tr>)}</tbody></table>
    {!pv.length && !od.length && !sp.length && <Empty>Ancora nessun documento.</Empty>}</>;
  return <>
    <Crumb>Clienti › {c.nome}</Crumb><div className="hrow">{back('clienti')}<h1>{c.nome}</h1><Tag t={c.tipo} c="vio" /><STag s={stc} />{st && <Tag t={'Trattativa: ' + FASI.find(f => f[0] === st.fase)[1]} c="amb" />}<Sp />
      {!c.disatt && <><Btn onClick={() => A.nuovaRich(c.id)}>+ Richiesta</Btn><Btn onClick={() => A.nuovaTratt(c.id)}>+ Trattativa</Btn>{['admin', 'comm', 'acc', 'amm'].includes(R()) && <Btn cls="pri" id={'btn-pv-' + c.id} onClick={() => A.nuovoPv(c.id)}>+ Preventivo</Btn>}</>}
      {R() === 'admin' && (c.disatt ? <Btn onClick={A.riattiva}>Riattiva</Btn> : <Btn cls="dang" id="btn-disattiva" onClick={A.disattiva}>Elimina dall'anagrafica</Btn>)}</div>
    {c.disatt && <div className="alert a-blu">Cliente disattivato il {fmt(c.disatt.q)} da {c.disatt.chi} · motivo: {c.disatt.motivo}. Non è più selezionabile, ma i suoi dati restano nei documenti già prodotti.</div>}
    {c.daValidare && <div className="alert a-vio"><span style={{ flex: 1 }}><b>Arrivato dal sito web.</b> Controlla i dati e valida la richiesta.</span><Btn cls="sm" onClick={() => go('richieste')}>Vai alle richieste</Btn></div>}
    <div className="grid side2"><div className="card"><Tabs items={tabs} cur={UI.tab} idp="tab-" onPick={t => set('tab', t)} />{body}</div>
      <div className="grid" style={{ alignContent: 'start' }}>
        <div className="card"><h2>Completezza anagrafica</h2><div className="bar"><b style={{ width: cp + '%', ...(cp === 100 ? { background: '#2e9d5b' } : {}) }} /></div><div className="small mut" style={{ marginTop: 6 }}>{cp}%{!c.sdi && !c.pec ? ' · manca SDI o PEC' : ''}{c.tipo === 'Azienda' && !c.piva ? ' · manca la partita IVA' : ''}</div></div>
        <div className="card"><h2>Riepilogo</h2><div className="grid g3"><div><div className="lab">Preventivi</div><div className="kpi">{pv.length}</div></div><div><div className="lab">Ordini</div><div className="kpi">{od.length}</div></div><div><div className="lab">Spedizioni</div><div className="kpi">{sp.length}</div></div></div></div>
        <div className="card small"><h2>Comunicazioni</h2>Il cliente non accede al gestionale: riceve preventivi in PDF e aggiornamenti a <b>{c.email}</b>.</div></div></div></>;
}

/* ---------- richieste ---------- */
const chiusa = s => ['Convertita', 'Chiusa', 'Scartata'].includes(s);
function Richieste() {
  const f = UI.fR || 'Aperte', L = S.richieste.filter(r => f === 'Tutte' || (f === 'Aperte' ? !chiusa(r.stato) : r.stato === f));
  return <>
    <Crumb>Richieste</Crumb><div className="hrow"><h1>Richieste</h1><Tag t={S.richieste.filter(r => !chiusa(r.stato)).length + ' aperte'} c="amb" /><Sp /><Btn id="btn-sito" onClick={A.sito}>Simula modulo dal sito web</Btn><Btn cls="pri" id="btn-nuova-rich" onClick={() => A.nuovaRich()}>+ Nuova richiesta</Btn></div>
    <Tabs items={['Aperte', 'Da validare', 'Convertita', 'Chiusa', 'Tutte'].map(x => [x, x === 'Convertita' ? 'Convertite' : x === 'Chiusa' ? 'Chiuse' : x])} cur={f} onPick={x => set('fR', x)} />
    {L.length ? <div className="card p0"><table className="stack"><thead><tr><th>Richiesta</th><th>Cliente</th><th>Canale</th><th>Priorità</th><th>Assegnata a</th><th>Stato</th><th></th></tr></thead><tbody>
      {L.map(r => <tr key={r.id}><td><b>{r.id}</b><div className="small mut">{r.titolo}</div>{r.descr && <div className="small mut" style={{ maxWidth: 340 }}>{r.descr}</div>}</td>
        <td><a href="#" onClick={e => { e.preventDefault(); go('clienti', r.cli); }}>{CL(r.cli).nome}</a></td><td>{r.canale}</td><td>{r.prio === 'Urgente' ? <Tag t="Urgente" c="red" /> : <Tag t="Normale" c="gry" />}</td>
        <td>{r.resp ? <AvN id={r.resp} /> : <span className="mut">—</span>}</td><td><Tag t={r.stato} c={r.stato === 'Convertita' ? 'grn' : ['Chiusa', 'Scartata'].includes(r.stato) ? 'gry' : r.stato === 'Da validare' ? 'vio' : 'amb'} /></td>
        <td className="n">{r.stato === 'Da validare' ? <div className="row" style={{ justifyContent: 'flex-end' }}><Btn cls="sm ok" id={'val-' + r.id} onClick={() => A.valida(r.id)}>Valida e assegna</Btn><Btn cls="sm" onClick={() => A.scarta(r.id)}>Scarta</Btn></div>
          : !chiusa(r.stato) ? <div className="row" style={{ justifyContent: 'flex-end' }}><Btn cls="sm pri" id={'conv-' + r.id} onClick={() => A.converti(r.id)}>→ Trattativa</Btn><Btn cls="sm" onClick={() => A.nuovoPv(r.cli)}>€ Preventivo</Btn><Btn cls="sm" onClick={() => A.chiudiRich(r.id)}>Chiudi</Btn></div> : null}</td></tr>)}</tbody></table></div>
      : <Empty card>Nessuna richiesta in questo filtro.</Empty>}</>;
}

/* ---------- trattative (kanban) ---------- */
function Trattative() {
  const [drop, setDrop] = useState(null);
  const tot = S.trattative.filter(t => !['vinta', 'persa'].includes(t.fase)).reduce((a, t) => a + t.val, 0);
  return <>
    <Crumb>Trattative</Crumb><div className="hrow"><h1>Trattative</h1><Tag t={'In corso: ' + eur(tot)} c="blu" /><span className="small mut">Trascina una scheda o cambia fase dal menu. Clic per aprirla.</span><Sp /><Btn cls="pri" id="btn-nuova-tratt" onClick={() => A.nuovaTratt()}>+ Nuova trattativa</Btn></div>
    <div className="kan">{FASI.map(f => { const L = S.trattative.filter(t => t.fase === f[0]); return (
      <div key={f[0]} className={'col ' + (drop === f[0] ? 'drop' : '')} onDragOver={e => { e.preventDefault(); setDrop(f[0]); }} onDragLeave={() => setDrop(null)}
        onDrop={e => { e.preventDefault(); setDrop(null); A.fase(e.dataTransfer.getData('text/plain'), f[0]); }}>
        <div className="row" style={{ marginBottom: 8 }}><b>{f[1]}</b><span className="mut small">{L.length}</span><Sp /><span className="small mut">{eur0(L.reduce((a, t) => a + t.val, 0))}</span></div>
        {L.map(t => <div key={t.id} className="kc" draggable onDragStart={e => e.dataTransfer.setData('text/plain', t.id)} id={'kc-' + t.id} onClick={e => { if (!e.target.closest('select')) A.apriTratt(t.id); }}>
          <b>{CL(t.cli).nome}</b><div className="small mut">{t.titolo}</div>
          <div className="row" style={{ marginTop: 6 }}><b className="small">{eur(t.val)}</b><span className="tag t-gry">{t.prob ?? 50}%</span><Sp /><Av id={t.resp} /></div>
          {t.next && <div className="small" style={{ marginTop: 6 }}>⏭ {t.next}{t.quando && <> · <span className="mut">{day(t.quando)}</span></>}</div>}
          <select className="in" style={{ height: 30, marginTop: 6, fontSize: 12 }} aria-label="Fase" value={t.fase} onChange={e => A.fase(t.id, e.target.value)}>{FASI.map(x => <option key={x[0]} value={x[0]}>{x[1]}</option>)}</select>
          {t.ferma && <div style={{ marginTop: 6 }}><Tag t="Ferma da 7+ giorni" c="amb" /></div>}</div>)}
      </div>); })}</div></>;
}

/* ---------- calendario ---------- */
function Calendario() {
  const days = [...Array(7)].map((_, k) => new Date(2026, 10, 20 + k)), oggi = day(clk()), GG = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  const it = d => S.appunt.filter(a => day(a.q) === day(d)).sort((a, b) => new Date(a.q) - new Date(b.q));
  return <>
    <Crumb>Calendario</Crumb><div className="hrow"><h1>Calendario</h1><span className="small mut">Appuntamenti, consegne, installazioni e richiami · sincronizzato con Google Calendar (integrazione a pagamento)</span><Sp /><Btn cls="pri" id="btn-nuovo-app" onClick={() => A.nuovoApp()}>+ Nuovo appuntamento</Btn></div>
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(180px,1fr))' }}>{days.map(d => { const L = it(d), oo = day(d) === oggi; return (
      <div key={d.getTime()} className="card" style={{ minHeight: 150, ...(oo ? { borderColor: 'var(--acc)', boxShadow: 'inset 0 3px var(--acc)' } : {}) }}>
        <div className="row" style={{ marginBottom: 8 }}><b>{GG[d.getDay()]} {d.getDate()}</b>{oo && <Tag t="Oggi" c="blu" />}</div>
        {L.length ? L.map((a, i) => <div key={i} style={{ borderLeft: `3px solid ${ART[a.tipo] || '#888'}`, padding: '4px 8px', marginBottom: 6, background: 'var(--soft)', borderRadius: '0 6px 6px 0' }}>
          <div className="small"><b>{hhmm(a.q)}</b> {a.titolo}</div><div className="small mut">{a.cli ? CL(a.cli).nome + ' · ' : ''}{U(a.chi).n}</div></div>) : <div className="small mut">Libero</div>}</div>); })}</div></>;
}

/* ---------- catalogo ---------- */
function Catalogo() {
  if (UI.sel && S.catalog[UI.sel]) {
    const i = IT(UI.sel);
    return <>
      <Crumb>Catalogo › {i.c}</Crumb><div className="hrow">{back('catalogo')}<h1>{i.n}</h1><Tag t={i.t} c="vio" /></div>
      <div className="grid side2"><div className="card"><h2>Prezzi e sconti concordati per listino</h2><table><thead><tr><th>Listino</th><th className="n">Prezzo</th><th className="n">Sconto concordato</th><th className="n">Margine</th></tr></thead><tbody>
        {LISTINI.map((l, k) => <tr key={l}><td>{l}</td><td className="n">{eur(i.p[k])}{recurring(i.c) ? ' / mese' : ''}</td><td className="n">{S.scontiListino[l]?.[i.c] ? S.scontiListino[l][i.c] + '%' : '—'}</td><td className="n">{unitCost(i.c) ? ((i.p[k] - unitCost(i.c)) / i.p[k] * 100).toFixed(1) + '%' : '—'}</td></tr>)}</tbody></table>
        <div className="small mut" style={{ marginTop: 6 }}>Oltre lo sconto concordato, o se il listino non ne prevede, decide l'amministratore.</div>
        {i.bom && <><h2 style={{ marginTop: 16 }}>Componenti (articoli di magazzino)</h2><table><thead><tr><th>Componente</th><th className="n">Q.tà</th>{SEDI.map(s => <th key={s} className="n">{s}</th>)}</tr></thead><tbody>
          {i.bom.map(([c, q]) => <tr key={c}><td>{IT(c).n}<div className="small mut">{c}</div></td><td className="n">{q}</td>{SEDI.map(s => <td key={s} className="n">{libero(c, s)}</td>)}</tr>)}</tbody></table>
          <div className="small mut" style={{ marginTop: 6 }}>Pezzi liberi per sede, aggiornati a ogni movimento.</div></>}</div>
        <div className="card"><h2>Dati</h2><div className="small"><b>Codice</b> {i.c}<br /><b>Costo</b> {eur(unitCost(i.c))}{i.durata && <><br /><b>Durata</b> {i.durata} mesi</>}</div></div></div></>;
  }
  return <>
    <Crumb>Catalogo</Crumb><div className="hrow"><h1>Catalogo</h1><Tag t={Object.keys(S.catalog).length + ' voci'} c="gry" /><Sp />{['admin', 'log'].includes(R()) && <Btn cls="pri" id="btn-nuovo-art" onClick={A.nuovoArt}>+ Nuovo articolo</Btn>}</div>
    <div className="card p0"><table className="stack"><thead><tr><th>Voce</th><th>Tipo</th><th className="n">Aziende B</th><th className="n">Sconto concordato</th><th className="n">Liberi (tutte le sedi)</th></tr></thead><tbody>
      {Object.values(S.catalog).map(i => <tr key={i.c} className="click" onClick={() => go('catalogo', i.c)}><td><b>{i.n}</b><div className="small mut">{i.c}</div></td><td><Tag t={TIPI_ART[i.t]} c={recurring(i.c) ? 'vio' : 'gry'} /></td>
        <td className="n">{eur(i.p[2])}{recurring(i.c) ? '/mese' : ''}</td><td className="n">{S.scontiListino['Aziende B'][i.c] ? S.scontiListino['Aziende B'][i.c] + '%' : '—'}</td><td className="n">{['componente', 'finito'].includes(i.t) ? SEDI.reduce((a, s) => a + libero(i.c, s), 0) : '—'}</td></tr>)}</tbody></table></div></>;
}

/* ---------- preventivi ---------- */
function Preventivi() {
  const sel = UI.sel && S.preventivi.find(p => p.id === UI.sel);
  if (sel) return <Preventivo p={sel} />;
  const list = S.preventivi;
  return <>
    <Crumb>Preventivi</Crumb><div className="hrow"><h1>Preventivi</h1><Sp />{['admin', 'comm', 'acc'].includes(R()) && <Btn cls="pri" id="btn-nuovo-pv" onClick={() => A.nuovoPv()}>+ Nuovo preventivo</Btn>}</div>
    {list.length ? <div className="card p0"><table className="stack"><thead><tr><th>Preventivo</th><th>Cliente</th><th>Responsabile</th><th>Stato</th><th className="n">Una tantum</th><th className="n">Mensile</th></tr></thead><tbody>
      {list.map(p => { const t = totals(p); return <tr key={p.id} className="click" id={'row-' + p.id} onClick={() => go('preventivi', p.id)}><td><b>{p.id}</b> · v{p.ver}</td><td>{CL(p.cli).nome}</td><td><AvN id={p.resp} /></td><td><STag s={p.stato} /></td><td className="n">{eur(t.one)}</td><td className="n">{t.mon ? eur(t.mon) : '—'}</td></tr>; })}</tbody></table></div>
      : <Empty card>Nessun preventivo. Apri un cliente e premi «+ Preventivo», oppure usa ⌘K.</Empty>}</>;
}
function Preventivo({ p }) {
  const t = totals(p), c = CL(p.cli), edit = ['Bozza', 'Rifiutato'].includes(p.stato) && (p.resp === UI.me || R() === 'admin'), mot = motivi(p), L = S.scontiListino[p.listino] || {};
  const [add, setAdd] = useState(Object.values(S.catalog).find(i => i.t !== 'componente')?.c);
  const num = (k, f, v, id) => <input key={p.id + k + f + v} className="in" style={{ width: 70, textAlign: 'right' }} type="number" min={f === 'qty' ? 1 : 0} max={f === 'sc' ? 50 : undefined} defaultValue={v} id={id} onBlur={e => A.setRiga(k, f, e.target.value)} onKeyDown={e => e.key === 'Enter' && e.target.blur()} />;
  return <>
    <Crumb>Preventivi › {p.id}</Crumb><div className="hrow">{back('preventivi')}<h1>{p.id} · {c.nome}</h1><STag s={p.stato} /><Tag t={'Versione ' + p.ver} c="gry" /><Sp />
      {edit && <Btn cls="pri" id="btn-conferma" onClick={A.pvInvia}>Conferma preventivo</Btn>}
      {p.stato === 'In approvazione' && R() === 'admin' && <Btn cls="ok" id="btn-approva" onClick={A.appr}>Decidi: approva o rifiuta</Btn>}
      {p.stato === 'Approvato' && (p.resp === UI.me || R() === 'admin') && <Btn cls="pri" id="btn-email" onClick={A.pvMail}>Invia al cliente</Btn>}
      {p.stato === 'Inviato' && (p.resp === UI.me || ['admin', 'comm'].includes(R())) && <><Btn cls="ok" id="btn-accetta" onClick={A.regAccetta}>Registra accettazione</Btn><Btn id="btn-rifiuto" onClick={() => A.rifiutaCli(p.id)}>Registra rifiuto</Btn></>}
      {['Approvato', 'Inviato', 'Accettato'].includes(p.stato) && <><Btn id="btn-portale" onClick={A.portale}>Anteprima PDF</Btn><Btn id="btn-stampa" onClick={A.stampa}><Ic k="print" /> Stampa</Btn></>}</div>
    {p.stato === 'In approvazione' && <div className="alert a-amb"><b>In attesa dell'amministratore.</b> {mot.join(' · ')}</div>}
    {p.dec && <div className={'alert ' + (p.dec.k.startsWith('Rifiutato') ? 'a-red' : 'a-grn')}><b>{p.dec.k}</b> da {p.dec.chi}: «{p.dec.com}»</div>}
    {edit && mot.length > 0 && <div className="alert a-amb">Alla conferma andrà all'amministratore: {mot.join(' · ')}</div>}
    {edit && !mot.length && p.righe.length > 0 && <div className="alert a-grn">Nessuno sconto fuori dai listini concordati: alla conferma è subito pronto da inviare.</div>}
    {p.stato === 'Accettato' && <div className="alert a-grn">Accettato online da <b>{p.acc.nome}</b> il {fmt(p.acc.q)} (versione {p.ver}, {p.acc.via}). Creato l'ordine del cliente <b>{p.ord}</b>.<Btn cls="sm" onClick={() => go('ordini', p.ord)}>Apri ordine</Btn></div>}
    {p.domanda && <div className="alert a-blu">Il cliente chiede: «{p.domanda}»</div>}
    <div className="grid g4" style={{ marginBottom: 12 }}><Box l="Cliente">{c.nome}</Box><Box l="Responsabile della pratica">{U(p.resp).n}</Box><Box l="Listino">{p.listino}</Box><Box l="Validità">30 giorni</Box></div>
    <div className="card p0" style={{ marginBottom: 12 }}><table><thead><tr><th>Prodotto o servizio</th><th className="n">Q.tà</th><th className="n">Prezzo</th><th className="n">Sconto %</th><th className="n">Totale</th><th>Pagamento</th><th></th></tr></thead><tbody>
      {p.righe.map((r, k) => { const i = IT(r.code), pu = price(r.code, p.listino); return <tr key={r.code + k}>
        <td><div className="row" style={{ flexWrap: 'nowrap' }}><div className="ph" style={{ width: 46, height: 38 }}><ProdImg img={i.img} /></div><div><b>{i.n}</b><div className="small mut">{i.c}{L[r.code] ? ` · sconto concordato fino al ${L[r.code]}%` : ''}</div></div></div>
          {i.bom && <div className="small mut" style={{ margin: '6px 0 0 56px' }}>{i.bom.map(([cc, q]) => `${q > 1 ? q + '× ' : ''}${IT(cc).n}`).join(' · ')}</div>}</td>
        <td className="n">{edit ? num(k, 'qty', r.qty, 'q-' + k) : r.qty}</td><td className="n">{eur(pu)}</td>
        <td className="n">{edit && !recurring(r.code) ? num(k, 'sc', r.sc, 'sc-' + k) : r.sc + '%'}</td>
        <td className="n"><b>{eur(pu * r.qty * (1 - r.sc / 100))}</b></td><td><Tag t={recurring(r.code) ? 'Mensile' : 'Una tantum'} c={recurring(r.code) ? 'vio' : 'gry'} /></td>
        <td>{edit && <Btn cls="sm" aria-label="Rimuovi" onClick={() => A.delRiga(k)}>×</Btn>}</td></tr>; })}</tbody></table>
      {edit && <div style={{ padding: '10px 12px' }} className="row"><select className="in" style={{ maxWidth: 420 }} id="add-code" value={add} onChange={e => setAdd(e.target.value)}>{Object.values(S.catalog).filter(i => i.t !== 'componente').map(i => <option key={i.c} value={i.c}>{i.n}</option>)}</select><Btn id="btn-add" onClick={() => A.addRiga(add)}>+ Aggiungi dal catalogo</Btn></div>}</div>
    <div className="grid side2"><div className="card"><h2>Storico</h2><div className="tl small">{[...p.st].reverse().map((s, i) => <div key={i}>{s[1]}<small>{fmt(s[0])} · {s[2]}</small></div>)}</div></div>
      <div className="card"><table><tbody><tr><td>Totale una tantum</td><td className="n">{eur(t.one)}</td></tr><tr><td>IVA 22%</td><td className="n">{eur(t.iva)}</td></tr><tr><td><b>Totale all'ordine</b></td><td className="n"><b>{eur(t.tot)}</b></td></tr><tr><td>Canoni e noleggi</td><td className="n">{eur(t.mon)} / mese</td></tr>
        {['admin', 'comm'].includes(R()) && <tr><td className="mut">Margine</td><td className={'n ' + (t.marg < S.regole.margine ? 'ko-i' : 'ok-i')}>{t.marg.toFixed(1)}%</td></tr>}</tbody></table></div></div></>;
}

/* ---------- ordini dei clienti ---------- */
function Ordini() {
  const sel = UI.sel && S.ordini.find(o => o.id === UI.sel);
  if (sel) return <Ordine o={sel} />;
  const L = S.ordini.filter(o => o.id !== 'OC-399');
  return <>
    <Crumb>Ordini clienti</Crumb><div className="hrow"><h1>Ordini dei clienti</h1><span className="small mut">Nascono dal preventivo accettato. Sono diversi dagli ordini ai fornitori.</span></div>
    {L.length ? <div className="card p0"><table className="stack"><thead><tr><th>Ordine del cliente</th><th>Cliente</th><th>Preventivo</th><th>Stato</th><th>Pezzi</th></tr></thead><tbody>
      {L.map(o => { const m = fabbisogno(o).reduce((a, x) => a + x.manca, 0); return <tr key={o.id} className="click" id={'row-' + o.id} onClick={() => go('ordini', o.id)}><td><b>{o.id}</b></td><td>{CL(o.cli).nome}</td><td>{o.pv}</td><td><STag s={o.stato} /></td>
        <td>{o.as?.stato === 'Completato' ? <Tag t="Assemblato" c="grn" /> : pronto(o) ? <Tag t="Tutti riservati" c="grn" /> : m ? <Tag t={m + ' da coprire'} c="red" /> : <Tag t="In arrivo" c="amb" />}</td></tr>; })}</tbody></table></div>
      : <Empty card>Ancora nessun ordine: nasce quando il cliente accetta un preventivo.</Empty>}</>;
}
function Ordine({ o }) {
  const f = fabbisogno(o), p = S.preventivi.find(x => x.id === o.pv) || { righe: [] }, fatto = o.as?.stato === 'Completato', man = f.some(x => x.manca) && !fatto, can2 = ['admin', 'log', 'mag'].includes(R());
  const canoni = p.righe.filter(r => recurring(r.code)), sp = S.sped.find(s => s.ord === o.id), i = OSTEP.indexOf(o.stato);
  return <>
    <Crumb>Ordini clienti › {o.id}</Crumb><div className="hrow">{back('ordini')}<h1>Ordine del cliente {o.id}</h1><STag s={o.stato} /><Tag t={CL(o.cli).nome} c="vio" /><Sp />
      {can2 && man && <Btn cls="pri" id="btn-proponi" onClick={A.proponi}>Trova i pezzi mancanti</Btn>}
      {o.stato === 'Pronto' && can2 && <Btn cls="pri" id="btn-spedisci" onClick={A.spedisci}><Ic k="spedizioni" /> Spedisci con corriere</Btn>}
      {sp && <Btn onClick={() => go('spedizioni', sp.id)}>Tracking {sp.id}</Btn>}</div>
    <div className="card" style={{ marginBottom: 12, paddingBottom: 4 }}><div className="small mut" style={{ marginBottom: 4 }}>Nato dal preventivo {o.pv} accettato da {p.acc?.nome || ''}</div>
      <div className="stp">{OSTEP.map((x, k) => <div key={x} data-n={k + 1} className={k < i || o.stato === 'Consegnato' ? 'done' : k === i ? 'cur' : ''}>{x}</div>)}</div></div>
    <div className="card p0" style={{ marginBottom: 12 }}><H2pad>Fabbisogno di pezzi · sede di lavoro: Centrale</H2pad><table><thead><tr><th>Articolo</th><th className="n">Serve</th><th className="n">Riservati</th><th className="n">In transito</th><th className="n">Ordinati</th><th className="n">Da coprire</th></tr></thead><tbody>
      {f.map(x => <tr key={x.code}><td><b>{IT(x.code).n}</b><div className="small mut">{x.code}</div></td><td className="n">{x.q}</td><td className="n">{fatto ? x.q : x.ris}</td><td className="n">{x.tr || '—'}</td><td className="n">{x.ord || '—'}</td><td className={'n ' + (x.manca && !fatto ? 'ko-i' : 'ok-i')}>{fatto ? '✓' : x.manca || '✓'}</td></tr>)}</tbody></table></div>
    <div className="grid side2"><div className="card"><h2>Collegati</h2><table><tbody>
      <tr><td>Preventivo accettato</td><td><Btn cls="sm" onClick={() => go('preventivi', o.pv)}>{o.pv}</Btn></td></tr>
      {S.trasf.filter(t => t.comm === o.id).map(t => <tr key={t.id}><td>Trasferimento {t.id} · {t.da} → {t.a}</td><td><STag s={t.stato} /> <Btn cls="sm" onClick={() => A.vediDDT(t.ddt)}>{t.ddt}</Btn></td></tr>)}
      {S.po.filter(x => x.comm === o.id).map(x => <tr key={x.id}><td>Ordine al fornitore {x.id} · {x.forn}</td><td><STag s={x.stato} /></td></tr>)}
      <tr><td>Assemblaggio</td><td><Tag t={o.as?.stato || '—'} c={fatto ? 'grn' : 'amb'} /></td></tr>
      {sp && <tr><td>Spedizione {sp.id} · {sp.corr}</td><td><STag s={sp.stato} /> <span className="small mut">{sp.track}</span></td></tr>}</tbody></table></div>
      <div className="card"><h2>Canoni e noleggi da attivare</h2>{canoni.length ? canoni.map(r => <div className="chk" key={r.code}><span className="tag t-vio">{r.qty} ×</span>{IT(r.code).n}</div>) : <div className="mut small">Nessuno</div>}
        <div className="small mut" style={{ marginTop: 6 }}>Passano al gestionale di fatturazione con il periodo di competenza.</div></div></div></>;
}

/* ---------- magazzini ---------- */
function Magazzini() {
  const tb = UI.tabM || 'giac', codes = Object.values(S.catalog).filter(i => ['componente', 'finito'].includes(i.t)).map(i => i.c);
  const head = <>
    <Crumb>Magazzini</Crumb><div className="hrow"><h1>Magazzini</h1><span className="small mut">1 centrale e 3 sedi</span><Sp />{['admin', 'log', 'acc', 'tec', 'mag'].includes(R()) && <Btn cls="pri" id="btn-nuovo-tr" onClick={A.nuovoTr}>+ Nuovo trasferimento</Btn>}</div>
    <Tabs items={[['giac', 'Giacenze'], ['tr', 'Trasferimenti'], ['arr', 'Arrivi e smistamento'], ['inv', 'Inventario'], ['ddt', 'Documenti di trasporto']]} cur={tb} idp="tabm-" onPick={t => set('tabM', t)} /></>;
  let body = null;
  if (tb === 'giac') body = <div className="card p0"><table className="stack"><thead><tr><th>Articolo</th>{SEDI.map(s => <th key={s} className="n">{s}<div style={{ fontWeight: 400 }}>liberi · riservati</div></th>)}</tr></thead><tbody>
    {codes.map(c => <tr key={c}><td><b>{IT(c).n}</b><div className="small mut">{c}</div></td>{SEDI.map(s => { const l = libero(c, s), r = riservato(c, s), t = transito(c, s); return <td key={s} className="n">{l}{r > 0 && <> · <span className="ko-i">{r}</span></>}{t > 0 && <> <span className="tag t-amb">+{t} in arrivo</span></>}</td>; })}</tr>)}</tbody></table></div>;
  if (tb === 'tr') body = S.trasf.length ? <div className="card p0"><table className="stack"><thead><tr><th>Trasferimento</th><th>Da → A</th><th>Pezzi</th><th>DDT e corriere</th><th>Stato</th><th></th></tr></thead><tbody>
    {S.trasf.map(t => <tr key={t.id}><td><b>{t.id}</b>{t.comm && <div className="small mut">per {t.comm}</div>}</td><td>{t.da} → {t.a}</td>
      <td className="small">{t.righe.map((r, i) => <div key={i}>{r.sped}× {IT(r.code).n}{r.bloc > 0 && <span className="ko-i"> ({r.bloc} bloccati)</span>}</div>)}</td>
      <td className="small"><a href="#" onClick={e => { e.preventDefault(); A.vediDDT(t.ddt); }}>{t.ddt}</a><br />{t.corr} · {t.track}</td><td><STag s={t.stato} /></td>
      <td className="n">{t.stato !== 'Ricevuto' && t.righe.some(r => r.sped) && <Btn cls="sm" id={'av-' + t.id} onClick={() => A.avanza(t.id)}>{{ 'Bolla creata': 'Segna ritirato', 'Ritirato': 'In transito', 'In transito': 'Ricevi in sede' }[t.stato]}</Btn>}</td></tr>)}</tbody></table></div> : <Empty card>Nessun trasferimento.</Empty>;
  if (tb === 'arr') { const L = S.po.filter(p => p.stato !== 'Ricevuto'), T = S.trasf.filter(t => t.stato === 'In transito');
    body = <><div className="alert a-blu"><Ic k="scan" style={{ width: 16, height: 16 }} /> Alla ricezione il CRM legge il DDT del fornitore (OCR), controlla quantità e seriali e propone lo <b>smistamento</b>: riserva per l'ordine del cliente, scorta, oppure trasferimento alla sede che ne ha bisogno.</div>
      <div className="card p0" style={{ marginBottom: 12 }}><H2pad>Merce in arrivo dai fornitori</H2pad>{L.length ? <table><thead><tr><th>Ordine</th><th>Fornitore</th><th>Per</th><th>Righe</th><th>Arrivo previsto</th><th></th></tr></thead><tbody>
        {L.map(p => <tr key={p.id}><td><b>{p.id}</b></td><td>{p.forn}</td><td>{p.comm}</td><td className="small">{p.righe.map((r, i) => <div key={i}>{r.qty - r.ric} × {IT(r.code).n}</div>)}</td><td>{day(p.arrivo)}</td><td className="n"><Btn cls="sm pri" id={'ric-' + p.id} onClick={() => A.ricevi(p.id)}>Ricevi e smista</Btn></td></tr>)}</tbody></table> : <Empty>Nessun arrivo atteso.</Empty>}</div>
      <div className="card p0"><H2pad>Trasferimenti in arrivo</H2pad>{T.length ? <table><tbody>{T.map(t => <tr key={t.id}><td><b>{t.id}</b> · {t.da} → {t.a}</td><td>{t.ddt}</td><td className="n"><Btn cls="sm" onClick={() => A.avanza(t.id)}>Scansiona e ricevi</Btn></td></tr>)}</tbody></table> : <Empty>Nessun trasferimento in viaggio.</Empty>}</div></>; }
  if (tb === 'inv') body = <div className="grid side2"><div className="card p0"><H2pad>Rettifiche di inventario</H2pad>{S.inv.length ? <table><thead><tr><th>Quando</th><th>Articolo</th><th>Sede</th><th className="n">Da → A</th><th>Motivo</th><th>Chi</th></tr></thead><tbody>
    {S.inv.map((x, i) => <tr key={i}><td>{fmt(x.q)}</td><td>{IT(x.code).n}</td><td>{x.sede}</td><td className="n">{x.da} → {x.a}</td><td>{x.mot}</td><td>{x.u}</td></tr>)}</tbody></table> : <Empty>Nessuna rettifica.</Empty>}</div>
    <form className="card" onSubmit={e => { e.preventDefault(); A.rettifica(Object.fromEntries(new FormData(e.currentTarget))); }}><h2>Conta e rettifica</h2>
      <div className="f"><label htmlFor="iv-s">Sede</label><select className="in" id="iv-s" name="s" defaultValue={ME().sede || 'Centrale'}>{SEDI.map(s => <option key={s}>{s}</option>)}</select></div><div style={{ height: 8 }} />
      <div className="f"><label htmlFor="iv-c">Articolo</label><select className="in" id="iv-c" name="c">{codes.map(c => <option key={c} value={c}>{IT(c).n}</option>)}</select></div><div style={{ height: 8 }} />
      <div className="f"><label htmlFor="iv-q">Quantità contata</label><input className="in" id="iv-q" name="q" type="number" /></div><div style={{ height: 8 }} />
      <div className="f"><label htmlFor="iv-m">Motivo</label><input className="in" id="iv-m" name="m" defaultValue="Conta di fine mese" /></div>
      <Btn type="submit" cls="pri" style={{ marginTop: 10 }}>Registra rettifica</Btn><div className="small mut" style={{ marginTop: 8 }}>Ogni rettifica crea un movimento non modificabile.</div></form></div>;
  if (tb === 'ddt') body = <><div className="alert a-blu">Ogni DDT contiene gli elementi richiesti dal D.P.R. 472/1996 (numero progressivo, data, cedente, cessionario, vettore, natura, qualità e quantità dei beni, causale). Si stampa, si salva in PDF o si scarica in XML secondo la struttura Peppol Despatch Advice pubblicata da AgID.</div>
    {S.ddt.length ? <div className="card p0"><table className="stack"><thead><tr><th>DDT</th><th>Data</th><th>Causale</th><th>Da → A</th><th>Vettore</th><th></th></tr></thead><tbody>
      {S.ddt.map(d => <tr key={d.num}><td><b>{d.num}</b></td><td>{day(d.data)}</td><td>{d.causale}</td><td className="small">{d.mitt.nome} → {d.dest.nome}</td><td>{d.vettore}</td><td className="n"><Btn cls="sm" onClick={() => A.vediDDT(d.num)}>Apri</Btn></td></tr>)}</tbody></table></div>
      : <Empty card>Nessun DDT emesso: nascono con trasferimenti e spedizioni.</Empty>}</>;
  return <>{head}{body}</>;
}

/* ---------- spedizioni e tracking ---------- */
const linkT = s => <a className="small" href="#" onClick={e => { e.preventDefault(); e.stopPropagation(); A.linkTrack(s.id); }}>link tracking</a>;
function Spedizioni() {
  const sel = UI.sel && S.sped.find(x => x.id === UI.sel);
  if (sel) return <Spedizione s={sel} />;
  const f = UI.fS || 'Tutte', L = S.sped.filter(s => f === 'Tutte' || (f === 'Eccezioni' ? SEXC.includes(s.stato) : f === 'In viaggio' ? ['Affidato al corriere', 'In transito', 'In consegna'].includes(s.stato) : s.stato === f));
  return <>
    <Crumb>Spedizioni e tracking</Crumb><div className="hrow"><h1>Spedizioni e tracking</h1><Tag t={S.proattivo ? 'Tracking proattivo attivo' : 'Tracking proattivo spento'} c={S.proattivo ? 'grn' : 'gry'} /><Tag t={'Multicarrier: ' + S.multi} c="blu" /><Sp />
      <Btn id="btn-webhook" onClick={A.webhookAll}><Ic k="sync" /> Ricevi aggiornamenti dai corrieri</Btn><Btn cls="pri" onClick={A.nuovaSped}>+ Spedizione manuale</Btn></div>
    <Tabs items={['Tutte', 'In viaggio', 'Eccezioni', 'Consegnato'].map(x => [x, x === 'Consegnato' ? 'Consegnate' : x])} cur={f} onPick={x => set('fS', x)} />
    <div className="card p0"><table className="stack"><thead><tr><th>Cliente</th><th>Ordine</th><th>Corriere e tracking</th><th>Spedita · prevista</th><th>Stato</th><th>Aggiornamento · origine</th><th>Note operatore</th></tr></thead><tbody>
      {L.length ? L.map(s => { const c = CL(s.cli); return <tr key={s.id} className="click" id={'row-' + s.id} onClick={() => go('spedizioni', s.id)}>
        <td><b>{c.nome}</b><div className="small mut">{c.cod} · {c.tel}<br />{c.email}</div></td><td>{s.ord}<div className="small mut">{s.id}</div></td>
        <td><b>{s.corr}</b><div className="small mut">{s.track}</div>{linkT(s)}</td><td className="small">{day(s.dSped)}<br />{day(s.dPrev)}</td>
        <td><STag s={s.stato} />{s.pend && <div style={{ marginTop: 4 }}><Tag t="Aggiornamento in attesa" c="amb" /></div>}{s.manual && <div className="small mut">corretto a mano</div>}</td>
        <td className="small">{fmt(s.upd)}<br /><Tag t={s.orig} c={s.orig === 'Manuale' ? 'gry' : 'blu'} /></td><td className="small">{s.note || '—'}</td></tr>; }) : <tr><td colSpan="7" className="empty">Nessuna spedizione.</td></tr>}</tbody></table></div>
    <div className="grid g3" style={{ marginTop: 14 }}>
      <div className="card small"><h3>Corrieri collegati</h3>{CORRIERI.filter(c => S.corrieri[c].on).map(c => <span key={c} className="tag t-gry" style={{ margin: '0 4px 4px 0' }}>{c} · {S.corrieri[c].modo}</span>)}{can('integrazioni') && <div style={{ marginTop: 6 }}><a href="#" onClick={e => { e.preventDefault(); go('integrazioni'); }}>Gestisci in Integrazioni</a></div>}</div>
      <div className="card small"><h3>Regola di priorità</h3>Una correzione manuale non viene sovrascritta da una sincronizzazione: l'aggiornamento del corriere resta «in attesa» finché l'operatore non lo accetta.</div>
      <div className="card small"><h3>Avvisi al cliente</h3>Con il tracking proattivo il cliente riceve WhatsApp, SMS o email a ogni cambio di stato, senza doverlo chiedere.</div></div></>;
}
function Spedizione({ s }) {
  const c = CL(s.cli), edit = ['admin', 'log', 'mag', 'acc'].includes(R());
  const inp = (f, t = 'text', v = s[f], ph) => <input key={s.id + f + v} className="in" type={t} defaultValue={t === 'date' ? iso(v) : v} placeholder={ph} disabled={!edit} onBlur={e => A.setSped(f, e.target.value)} onKeyDown={e => e.key === 'Enter' && e.target.blur()} />;
  return <>
    <Crumb>Spedizioni › {s.id}</Crumb><div className="hrow">{back('spedizioni')}<h1>{s.id} · {c.nome}</h1><STag s={s.stato} /><Tag t={s.corr} c="blu" /><Sp />
      <Btn id={'btn-wh-' + s.id} onClick={() => A.webhook(s.id)}><Ic k="sync" /> Simula webhook del corriere</Btn><Btn onClick={() => A.inviaLink(s.id)}><Ic k="wa" /> Invia link al cliente</Btn>{s.ddt && <Btn onClick={() => A.vediDDT(s.ddt)}><Ic k="dl" /> DDT</Btn>}</div>
    {s.pend && <div className="alert a-amb"><span style={{ flex: 1 }}><b>Il corriere segnala «{s.pend.stato}»</b> ({s.pend.orig}, {fmt(s.pend.q)}). Lo stato era stato corretto a mano: per la regola di priorità serve una conferma.</span><Btn cls="sm ok" onClick={() => A.pendOk(s.id)}>Accetta</Btn><Btn cls="sm" onClick={() => A.pendNo(s.id)}>Mantieni la correzione</Btn></div>}
    <div className="card" style={{ marginBottom: 12 }}><Stepper s={s} />{SEXC.includes(s.stato) && <div className="alert a-red" style={{ margin: 0 }}>Eccezione: <b>{s.stato}</b>{s.note ? ' · ' + s.note : ''}</div>}</div>
    <div className="grid side2"><div className="card"><h2>Pannello amministrativo</h2><div className="grid g3">
      <Ro l="ID cliente">{c.cod}</Ro><Ro l="Nome cliente">{c.nome}</Ro><Ro l="Telefono">{c.tel}</Ro><Ro l="Email">{c.email}</Ro><Ro l="Numero ordine">{s.ord}</Ro>
      <div className="f"><label>Corriere</label><select className="in" value={s.corr} disabled={!edit} onChange={e => A.setSped('corr', e.target.value)}>{CORRIERI.map(x => <option key={x}>{x}</option>)}</select></div>
      <div className="f"><label>Numero tracking</label>{inp('track')}</div>
      <Ro l="Link tracking"><a href="#" onClick={e => { e.preventDefault(); A.linkTrack(s.id); }}>{trackLink(s).replace('https://', '')}</a></Ro>
      <div className="f"><label>Data spedizione</label>{inp('dSped', 'date')}</div><div className="f"><label>Consegna prevista</label>{inp('dPrev', 'date')}</div>
      <div className="f"><label>Stato spedizione</label><select className="in" id="sp-stato" value={s.stato} disabled={!edit} onChange={e => A.setSped('stato', e.target.value)}><optgroup label="Percorso">{SST.map(x => <option key={x}>{x}</option>)}</optgroup><optgroup label="Eccezioni">{SEXC.map(x => <option key={x}>{x}</option>)}</optgroup></select></div>
      <Ro l="Ultimo aggiornamento">{fmt(s.upd)}</Ro><Ro l="Origine dei dati"><Tag t={s.orig} c={s.orig === 'Manuale' ? 'gry' : 'blu'} /></Ro></div>
      <div className="f" style={{ marginTop: 10 }}><label>Note operatore</label>{inp('note', 'text', s.note, 'Eventuali anomalie')}</div>
      <div className="small mut" style={{ marginTop: 8 }}>Ogni modifica a mano è registrata con utente e ora e diventa «correzione manuale»: le sincronizzazioni successive non la sovrascrivono senza conferma.</div></div>
      <div className="card"><h2>Cronologia</h2><div className="tl small">{[...s.ev].reverse().map((e, i) => <div key={i}><b>{e[1]}</b> <Tag t={e[2]} c={e[2] === 'Manuale' ? 'gry' : 'blu'} /><small>{fmt(e[0])}{e[3] ? ' · ' + e[3] : ''}</small></div>)}</div></div></div></>;
}

/* ---------- fornitori e telefonate ---------- */
function Fornitori() {
  return <>
    <Crumb>Fornitori e telefonate</Crumb><div className="hrow"><h1>Fornitori e telefonate</h1><Tag t="Centralino VoIP · livello 3" c="vio" /><Sp />
      <Btn id="btn-chiama" onClick={() => A.regTel(true)}><Ic k="fornitori" /> Chiama dal CRM</Btn><Btn id="btn-nuovo-forn" onClick={A.nuovoForn}>+ Fornitore</Btn><Btn id="btn-nuovo-po" onClick={A.nuovoPO}>+ Ordine al fornitore</Btn><Btn cls="pri" id="btn-regtel" onClick={() => A.regTel(false)}>Registra telefonata</Btn></div>
    <div className="grid side2"><div className="card p0"><H2pad>Ordini ai fornitori</H2pad>{S.po.length ? <table><thead><tr><th>Ordine</th><th>Fornitore</th><th>Per</th><th>Righe</th><th>Arrivo</th><th>Stato</th></tr></thead><tbody>
      {S.po.map(p => <tr key={p.id}><td><b>{p.id}</b></td><td>{p.forn}</td><td>{p.comm}</td><td className="small">{p.righe.map((r, i) => <div key={i}>{r.ric}/{r.qty} {IT(r.code).n}</div>)}</td><td>{day(p.arrivo)}</td><td><STag s={p.stato} /></td></tr>)}</tbody></table> : <Empty>Nessun ordine ai fornitori.</Empty>}</div>
      <div className="card"><h2>Fornitori</h2>{S.fornitori.map(f => <div className="chk" key={f.n}><b>{f.n}</b><Sp /><span className="small mut">{f.gg} giorni · prezzo {f.k > 1 ? '+' : ''}{Math.round((f.k - 1) * 100)}%</span></div>)}</div></div>
    <div className="card p0" style={{ marginTop: 14 }}><H2pad>Registro telefonate · chi ha chiamato e chi ha registrato</H2pad><table className="stack"><thead><tr><th>Quando</th><th>Fornitore</th><th>Ha telefonato</th><th>Registrato da</th><th>Per</th><th>Esito</th><th>Origine</th></tr></thead><tbody>
      {[...S.calls].reverse().map(c => <tr key={c.id}><td>{fmt(c.q)}</td><td>{c.forn}</td><td><b>{U(c.chi).n}</b></td><td>{U(c.reg).n}</td><td>{c.comm}</td><td>{c.esito}</td><td><Tag t={c.orig} c={c.orig === 'Centralino VoIP' ? 'blu' : 'gry'} /></td></tr>)}</tbody></table></div></>;
}

/* ---------- assemblaggio ---------- */
function Assemblaggio() {
  const L = S.ordini.filter(o => o.as && o.id !== 'OC-399'), bl = S.avvisi.filter(a => a.blocco && !a.chiuso), tec = ['tec', 'admin'].includes(R());
  return <>
    <Crumb>Assemblaggio</Crumb><div className="hrow"><h1>Assemblaggio</h1></div>
    {bl.map(b => <div key={b.id} className="alert a-red"><span style={{ flex: 1 }}><b>Blocco momentaneo.</b> {b.t}</span>{tec && <><Btn cls="sm" id={'mant-' + b.id} onClick={() => A.mantieni(b.id)}>Mantieni la riserva</Btn><Btn cls="sm" onClick={() => A.rilascia(b.id)}>Rilascia il pezzo</Btn></>}</div>)}
    {L.length ? L.map(o => { const f = fabbisogno(o), fatto = o.as.stato === 'Completato', ok = fatto ? f.length : f.filter(x => x.ris >= x.q).length; return (
      <div className="card" key={o.id} style={{ marginBottom: 12 }}><div className="hrow" style={{ marginBottom: 8 }}><h2 style={{ margin: 0 }}>{o.id} · {CL(o.cli).nome}</h2><Tag t={o.as.stato} c={fatto ? 'grn' : o.as.stato === 'In lavorazione' ? 'vio' : 'amb'} /><Sp />
        {o.as.stato === 'In attesa pezzi' && pronto(o) && tec && <Btn cls="pri" id="btn-avvia" onClick={() => A.avvia(o.id)}>Avvia assemblaggio</Btn>}
        {o.as.stato === 'In lavorazione' && tec && <Btn cls="ok" id="btn-seriali" onClick={() => A.seriali(o.id)}>Registra seriali e chiudi</Btn>}</div>
        <div className="bar" style={{ marginBottom: 8 }}><b style={{ width: (f.length ? ok / f.length * 100 : 0) + '%' }} /></div><div className="small mut" style={{ marginBottom: 8 }}>{ok} pezzi su {f.length} pronti nella sede di lavoro</div>
        <table><tbody>{f.map(x => <tr key={x.code}><td>{IT(x.code).n}</td><td className="n">{fatto ? x.q : x.ris}/{x.q}</td><td>{fatto || x.ris >= x.q ? <Tag t="Pronto" c="grn" /> : x.tr ? <Tag t="In trasferimento" c="amb" /> : x.ord ? <Tag t="Ordinato al fornitore" c="blu" /> : <Tag t="Mancante" c="red" />}</td></tr>)}</tbody></table>
        {o.as.seriali && <div className="small" style={{ marginTop: 8 }}><b>Seriali PC finiti:</b> {o.as.seriali.join(', ')}</div>}</div>); }) : <Empty card>Nessun assemblaggio in coda.</Empty>}</>;
}

/* ---------- centralino AI ---------- */
function Centralino() {
  const ch = UI.chCanale || 'Telefono';
  return <>
    <Crumb>Centralino AI</Crumb><div className="hrow"><h1>Centralino AI</h1><span className="small mut">Risponde su telefono, WhatsApp, email e chat leggendo ordini e spedizioni dal database centralizzato</span><Sp />{S.moduli.voice ? <Tag t="AI Voice Agent attivo" c="grn" /> : <Tag t="AI Voice Agent spento" c="gry" />}</div>
    <div className="grid side2"><div className="card"><div className="row" style={{ marginBottom: 10 }}><Tabs style={{ margin: 0, border: 0 }} items={['Telefono', 'WhatsApp', 'Email', 'Chat'].map(x => [x, x])} cur={ch} onPick={x => set('chCanale', x)} /><Sp />
      <Btn cls="sm" id="btn-chatdemo" onClick={A.chatDemo}><Ic k="play" /> Riproduci l'esempio</Btn><Btn cls="sm" onClick={A.chatReset}>Nuova conversazione</Btn></div><ChatBox /></div>
      <div className="grid" style={{ alignContent: 'start' }}><div className="card"><h2>Cosa fa l'AI</h2><div className="small" id="ai-log">{(UI.aiLog && UI.aiLog.length ? UI.aiLog : ['In attesa di una conversazione.']).map((x, i) => <div className="chk" key={i}>{x}</div>)}</div></div>
        <div className="card small"><h2>Dati del cliente dettati al telefono</h2><p className="mut" style={{ marginTop: 0 }}>L'AI vocale estrae nome, telefono ed email mentre il cliente parla e prepara la scheda, che l'operatore conferma.</p><Btn cls="sm" onClick={A.dettatura}><Ic k="mic" /> Prova la dettatura</Btn></div>
        <div className="card small"><h2>Passaggio a un operatore</h2>Se il cliente lo chiede o l'AI non è sicura, la conversazione passa a una persona con tutto lo storico (Human Handover).</div></div></div></>;
}

/* ---------- integrazioni ---------- */
const ModCard = ({ k, t, d, children }) => <div className={'mod ' + (S.moduli[k] ? '' : 'off')}><div style={{ flex: 1 }}><b>{t}</b><span className="small mut">{d}</span>{children}</div><Sw on={S.moduli[k]} label={t} onChange={v => A.setMod(k, v)} /></div>;
function Integrazioni() {
  const tb = UI.tabI || 'corr';
  const head = <><Crumb>Integrazioni</Crumb><div className="hrow"><h1>Integrazioni e moduli</h1><span className="small mut">L'amministratore attiva o spegne ogni collegamento senza modificare il codice</span></div>
    <Tabs items={[['corr', 'Corrieri e tracking'], ['arch', 'Moduli del centralino'], ['auto', 'Automazioni'], ['com', 'Comunicazioni'], ['prio', 'Regole di priorità']]} cur={tb} onPick={t => set('tabI', t)} /></>;
  let body;
  if (tb === 'corr') body = <><div className="grid side2"><div className="card"><h2>Corrieri</h2><div className="carr">{CORRIERI.map(c => <div key={c} style={S.corrieri[c].on ? undefined : { opacity: 0.55 }}><div className="row"><b>{c}</b><Sp /><Sw on={S.corrieri[c].on} label={c} onChange={v => A.setMod('corr.' + c, v)} /></div>
    <select className="in" style={{ height: 30, marginTop: 6, fontSize: 12 }} aria-label={'Modalità ' + c} value={S.corrieri[c].modo} onChange={e => A.setCorrModo(c, e.target.value)}>{MODI.map(m => <option key={m}>{m}</option>)}</select></div>)}</div>
    <div className="row" style={{ marginTop: 12 }}><div className="f" style={{ flex: 1 }}><label>Piattaforma multicarrier</label><select className="in" value={S.multi} onChange={e => { S.multi = e.target.value; commit(); }}>{MULTI.map(m => <option key={m}>{m}</option>)}</select></div>
      <div className="f"><label>Tracking proattivo</label><div className="row" style={{ height: 38 }}><Sw on={S.proattivo} label="Tracking proattivo" onChange={v => A.setMod('proattivo', v)} /><span className="small">{S.proattivo ? 'Attivo' : 'Spento'}</span></div></div></div>
    <div className="small mut" style={{ marginTop: 8 }}>La disponibilità delle singole funzioni dipende dalle API, dai contratti e dalle autorizzazioni dei corrieri.</div></div>
    <div className="card"><h2>Flusso dei dati</h2><Flusso /></div></div>
    <div className="card p0" style={{ marginTop: 14 }}><H2pad>Modalità di gestione del tracking</H2pad><table><thead><tr><th>Modello</th><th>Descrizione</th><th>Nel CRM</th></tr></thead><tbody>{TRK.map((t, k) => <tr key={k}><td><b>{t[0]}</b></td><td>{t[1]}</td><td className="small">{['Pannello spedizione', 'Campo link tracking', 'Corrieri in modalità API', 'Corrieri in modalità Webhook', 'Piattaforma ' + S.multi, 'Centralino AI', 'Interruttore «tracking proattivo»'][k]}</td></tr>)}</tbody></table>
      <div className="small mut" style={{ padding: '8px 14px 12px' }}>Piattaforme multicarrier valutate: AfterShip, 17TRACK, Sendcloud, Shippo, EasyPost.</div></div></>;
  if (tb === 'arch') body = <><div className="mods">{MODS.map(m => <ModCard key={m[0]} k={m[0]} t={m[1]} d={m[2]} />)}</div><div className="alert a-blu" style={{ marginTop: 14 }}>Struttura ibrida: ogni dato può arrivare da inserimento manuale, importazione file, API o webhook, con regole di priorità che proteggono le correzioni manuali.</div></>;
  if (tb === 'auto') body = <><div className="mods">{[['ocr', 'Inserimento tramite OCR', 'Estrazione dei dati da fatture, documenti di trasporto ed etichette della merce in arrivo', 'Prova OCR', A.ocrDemo], ['aivoce', 'Inserimento tramite AI vocale', "Il cliente comunica i dati durante la telefonata; l'AI li trascrive nella scheda", 'Prova la dettatura', A.dettatura], ['erp', 'Sincronizzazione ERP/CRM', 'Collegamento con i gestionali aziendali e con le anagrafiche clienti', 'Sincronizza ora', A.erpSync], ['edi', 'Integrazione SFTP/EDI', 'Scambio di file e documenti commerciali tra aziende (ordini, DDT, listini)', 'Invia un file di prova', A.ediSend]].map(m =>
    <ModCard key={m[0]} k={m[0]} t={m[1]} d={m[2]}><div style={{ marginTop: 8 }}><Btn cls="sm" disabled={!S.moduli[m[0]]} onClick={m[4]}>{m[3]}</Btn></div></ModCard>)}</div>
    {S.syncLog && <div className="card small" style={{ marginTop: 14 }}><h3>Ultime sincronizzazioni</h3>{S.syncLog.slice(0, 6).map((x, i) => <div key={i}>{x}</div>)}</div>}</>;
  if (tb === 'com') body = <><div className="alert a-amb">Email, WhatsApp Business e Google Calendar sono <b>servizi a pagamento</b>: il costo dipende dal fornitore e dal volume di messaggi e va aggiunto al canone del CRM.</div><div className="mods">{[['email', 'Email', 'Caselle personali collegate alle schede'], ['wa', 'WhatsApp Business', 'Messaggi dalla scheda e notifiche di tracking'], ['gcal', 'Google Calendar', 'Appuntamenti sincronizzati nei due sensi'], ['voip', 'Centralino VoIP', "Chiamate dal CRM e riconoscimento dell'interno"]].map(m =>
    <ModCard key={m[0]} k={m[0]} t={m[1]} d={m[2]}><div style={{ marginTop: 6 }}><Tag t="A pagamento" c="amb" /></div></ModCard>)}</div></>;
  if (tb === 'prio') body = <div className="grid side2"><div className="card"><h2>Chi vince se due fonti non concordano</h2><ol style={{ margin: 0, paddingLeft: 18 }}>{S.priorita.map((p, k) => <li key={p} className="chk" style={{ display: 'list-item' }}><b>{p}</b> {k ? <Btn cls="sm" aria-label="Sposta su" onClick={() => A.prioSu(k)}>↑</Btn> : <Tag t="Vince sempre" c="grn" />}</li>)}</ol></div>
    <div className="card small"><h2>Esempio</h2>L'operatore corregge a mano «Indirizzo errato» in «In consegna» dopo una telefonata. Un'ora dopo il webhook del corriere manda ancora «Indirizzo errato»: il CRM non sovrascrive, mostra l'aggiornamento come «in attesa» e chiede conferma.</div></div>;
  return <>{head}{body}</>;
}
function Flusso() {
  return <svg viewBox="0 0 320 300" style={{ width: '100%' }} role="img" aria-label="Flusso dei dati di tracking" fontSize="11" fontFamily="Inter">
    {['DHL · UPS · FedEx · GLS · DPD', 'PostNL · BRT · SDA · TNT'].map((t, k) => <g key={k}><rect x="20" y={10 + k * 30} width="280" height="24" rx="6" fill="var(--soft)" stroke="var(--line)" /><text x="160" y={26 + k * 30} textAnchor="middle" fill="currentColor">{t}</text></g>)}
    <path d="M160 64v18" stroke="var(--acc)" strokeWidth="2" /><rect x="40" y="84" width="240" height="28" rx="7" fill="var(--blu)" stroke="var(--acc)" /><text x="160" y="102" textAnchor="middle" fill="currentColor" fontWeight="600">API · Webhook · Multicarrier</text>
    <path d="M160 112v18" stroke="var(--acc)" strokeWidth="2" /><rect x="40" y="130" width="240" height="28" rx="7" fill="var(--soft)" stroke="var(--line)" /><text x="160" y="148" textAnchor="middle" fill="currentColor">Acquisizione e sincronizzazione</text>
    <path d="M160 158v18" stroke="var(--acc)" strokeWidth="2" /><rect x="60" y="176" width="200" height="28" rx="7" fill="var(--grn)" stroke="#2e9d5b" /><text x="160" y="194" textAnchor="middle" fill="currentColor" fontWeight="600">Database centralizzato</text>
    <path d="M160 204v18" stroke="var(--acc)" strokeWidth="2" /><rect x="80" y="222" width="160" height="28" rx="7" fill="var(--vio)" stroke="#7a4cc2" /><text x="160" y="240" textAnchor="middle" fill="currentColor" fontWeight="600">Centralino AI</text>
    {['Telefono', 'WhatsApp', 'Email', 'Chat'].map((t, k) => <g key={t}><path d={`M160 250L${44 + k * 77} 270`} stroke="var(--line)" /><rect x={14 + k * 77} y="270" width="62" height="22" rx="6" fill="var(--card)" stroke="var(--line)" /><text x={45 + k * 77} y="285" textAnchor="middle" fill="currentColor">{t}</text></g>)}
  </svg>;
}

/* ---------- fatturazione esterna ---------- */
function Fatturazione() {
  const L = S.docs, cm = comm();
  const [st, setSt] = useState(null), [busy, setBusy] = useState(false);
  useEffect(() => { fetch('/api/commercialista').then(r => r.json()).then(setSt).catch(() => setSt({ trasmissioni: [] })); }, [L.filter(d => d.stato === 'Trasmesso').length]);
  const canali = st?.canali || { email: { nome: 'Email', attivo: true }, pec: { nome: 'PEC', attivo: true }, sftp: { nome: 'Cartella condivisa (SFTP)', attivo: false }, api: { nome: 'Software del commercialista', attivo: false } };
  const row = d => { const ck = checks(d), ok = ck.every(x => x[1]); return { d, ck, ok, st: d.stato === 'Da trasmettere' && !ok ? 'Dati incompleti' : d.stato, p: S.preventivi.find(q => q.id === d.rif) }; };
  const R = L.map(row), pronti = R.filter(x => x.d.stato === 'Da trasmettere' && x.ok && x.p);
  const tx = async ids => { setBusy(true); await A.trasmetti(ids); setBusy(false); };
  return <>
    <Crumb>Amministrazione › Commercialista</Crumb>
    <div className="hrow"><h1>Trasmissione al commercialista</h1><span className="small mut">Il gestionale non emette fatture: trasmette al commercialista i preventivi accettati.</span><Sp />
      <Btn cls="pri" id="btn-trasmetti-tutti" disabled={!pronti.length || busy} onClick={() => tx(pronti.map(x => x.d.id))}>Trasmetti i pronti ({pronti.length})</Btn></div>
    <div className="grid side2" style={{ marginBottom: 14 }}>
      <div className="card"><h2>Destinatario</h2>
        <div className="row" style={{ marginBottom: 10 }}><span className="small mut">Canale:</span>{Object.entries(canali).map(([k, c]) => <button type="button" key={k} className="chip" disabled={!c.attivo} title={c.attivo ? '' : 'Da configurare quando sapremo quale sistema usa il commercialista'} style={cm.canale === k ? { borderColor: 'var(--acc)', background: 'var(--blu)' } : c.attivo ? undefined : { opacity: 0.5, cursor: 'not-allowed' }} onClick={() => c.attivo && A.setComm('canale', k)}>{c.nome}{c.attivo ? '' : ' · presto'}</button>)}</div>
        <div className="grid g3">
          <div className="f"><label htmlFor="cm-nome">Studio</label><input className="in" id="cm-nome" defaultValue={cm.nome} onBlur={e => A.setComm('nome', e.target.value)} /></div>
          <div className="f"><label htmlFor="cm-email">Email</label><input className="in" id="cm-email" type="email" defaultValue={cm.email} onBlur={e => A.setComm('email', e.target.value)} /></div>
          <div className="f"><label htmlFor="cm-pec">PEC</label><input className="in" id="cm-pec" type="email" defaultValue={cm.pec} onBlur={e => A.setComm('pec', e.target.value)} /></div>
        </div></div>
      <div className="card small"><h2>Cosa riceve</h2>Un file <b>CSV che si apre con Excel</b> (una riga per voce: cliente, P.IVA o codice fiscale, SDI o PEC, articolo, quantità, prezzo, sconto, imponibile, IVA, totale, canoni mensili) e <b>un PDF per ogni preventivo</b>. Ogni invio resta nello storico con data, canale ed esito.
        {st?.demo !== false && <div className="alert a-amb" style={{ marginTop: 10, marginBottom: 0 }}>Ambiente demo: l'invio è simulato, nessuna email parte davvero. Gli allegati si possono scaricare.</div>}</div>
    </div>
    {R.length ? <div className="card p0"><table className="stack"><thead><tr><th>Preventivo</th><th>Cliente</th><th className="n">Totale</th><th>Controlli</th><th>Stato</th><th></th></tr></thead><tbody>
      {R.map(({ d, ck, ok, st: s, p }) => <tr key={d.id}><td><b>{d.rif}</b><div className="small mut">{d.ord ? 'Ordine ' + d.ord : d.tipo}</div></td><td>{CL(d.cli).nome}</td><td className="n">{p ? eur(totals(p).tot) : '—'}</td>
        <td className="small">{ck.map(x => <Ok key={x[0]} ok={x[1]}>{x[0]}</Ok>)}</td><td><STag s={s} />{d.esito && <div className="small mut">{d.esito}</div>}</td>
        <td className="n">{p && <Btn cls="sm" onClick={() => A.pdfPv(p.id)}><Ic k="print" /> PDF</Btn>} {d.stato === 'Da trasmettere' && (ok ? <Btn cls="sm pri" id={'tx-' + d.id} disabled={busy} onClick={() => tx([d.id])}>Trasmetti</Btn> : <Btn cls="sm" id={'fix-' + d.id} onClick={() => go('clienti', d.cli, 'fisc')}>Completa i dati</Btn>)}
          {d.stato === 'Trasmesso' && <><Btn cls="sm" id={'reg-' + d.id} onClick={() => A.ricevuta(d.id)}>Registrato</Btn> <Btn cls="sm" onClick={() => A.daCorreggere(d.id)}>Da ritrasmettere</Btn></>}</td></tr>)}</tbody></table></div>
      : <Empty card>Nessun preventivo da trasmettere: compaiono qui quando un cliente accetta un preventivo.</Empty>}
    <div className="card p0" style={{ marginTop: 14 }}><H2pad>Storico trasmissioni</H2pad><table className="stack"><thead><tr><th>Quando</th><th>Canale</th><th>Destinatario</th><th>Preventivi</th><th>Esito</th><th>Da</th></tr></thead><tbody>
      {!st ? <tr><td colSpan="6" className="empty">Caricamento…</td></tr> : st.trasmissioni?.length ? st.trasmissioni.map((t, i) => <tr key={i}><td>{new Date(t.q).toLocaleString('it-IT')}</td><td>{t.canale}</td><td>{t.dest}</td><td>{t.preventivi.join(', ')}</td><td className="small">{t.simulato ? <Tag t="Simulato" c="amb" /> : <Tag t="Inviato" c="grn" />} {t.file.length} allegati</td><td>{t.utente}</td></tr>) : <tr><td colSpan="6" className="empty">Ancora nessuna trasmissione.</td></tr>}
    </tbody></table></div></>;
}

/* ---------- impostazioni ---------- */
function Impostazioni() {
  const tb = UI.tabS || 'prev', rg = S.regole;
  const [cx, setCx] = useState(''), [bloccati, setBloccati] = useState(null);
  useEffect(() => { if (tb === 'sic') fetch('/api/accessi').then(r => r.json()).then(j => setBloccati(j.bloccati || [])).catch(() => setBloccati([])); }, [tb, S.log.length]);
  const numIn = (v, fn, p = {}) => <input key={String(v)} className="in" type="number" defaultValue={v} onBlur={e => fn(e.target.value)} onKeyDown={e => e.key === 'Enter' && e.target.blur()} {...p} />;
  const head = <><Crumb>Impostazioni</Crumb><div className="hrow"><h1>Impostazioni</h1></div>
    <Tabs items={[['prev', 'Preventivi e sconti'], ['campi', 'Campi obbligatori'], ['sic', 'Sicurezza'], ['inst', 'Installazione'], ['prn', 'Stampanti e dispositivi'], ['sito', 'Sito vetrina'], ['ute', 'Utenti e permessi']]} cur={tb} idp="tabs-" onPick={t => set('tabS', t)} /></>;
  let body;
  if (tb === 'prev') body = <><div className="alert a-amb">Ogni sconto passa dall'amministratore, tranne quelli previsti dai listini di scontistica decisi in anticipo.</div><div className="grid side2">
    <div className="card p0"><H2pad>Listini di scontistica concordati (% massima senza approvazione)</H2pad><table><thead><tr><th>Articolo</th>{LISTINI.map(l => <th key={l} className="n">{l}</th>)}</tr></thead><tbody>
      {Object.values(S.catalog).filter(i => !['componente', 'canone', 'noleggio'].includes(i.t)).map(i => <tr key={i.c}><td>{i.n}</td>{LISTINI.map(l => <td key={l} className="n">{numIn(S.scontiListino[l][i.c] || 0, v => A.setSconto(l, i.c, v), { style: { width: 70, textAlign: 'right' }, min: 0, max: 50, 'aria-label': `Sconto ${i.n} ${l}` })}</td>)}</tr>)}</tbody></table></div>
    <div className="card"><h2>Altre regole</h2><div className="f"><label>Margine minimo (tutti i preventivi) %</label>{numIn(rg.margine, A.setMargine)}</div><div className="small mut" style={{ marginTop: 8 }}>Se l'amministratore non risponde: promemoria dopo {rg.promemoria} ore lavorative, poi passa al vice ({U(rg.vice).n}).</div></div></div></>;
  if (tb === 'campi') body = <div className="grid side2"><div className="card"><h2>Campi obbligatori di base (sempre richiesti)</h2>{['Nome e cognome o ragione sociale', 'Telefono', 'Email', 'Canale di provenienza'].map(x => <div className="chk" key={x}><span className="ok-i">✓</span>{x}</div>)}
    <h2 style={{ marginTop: 16 }}>Campi aggiuntivi da rendere obbligatori</h2>{[['piva', 'Partita IVA (aziende)'], ['cf', 'Codice fiscale'], ['ind', 'Indirizzo completo'], ['sdipec', 'Codice SDI o PEC'], ['ref', 'Almeno un referente (aziende)']].map(x => <div className="chk" key={x[0]}><Sw on={S.campi[x[0]]} label={x[1]} onChange={v => A.setMod('campo.' + x[0], v)} /><span>{x[1]}</span></div>)}
    {(S.campiExtra || []).map((x, i) => <div className="chk" key={i}><span className="ok-i">✓</span>{x} <span className="tag t-gry">personalizzato</span></div>)}
    <div className="row" style={{ marginTop: 10 }}><input className="in" id="cx-n" placeholder="Nuovo campo, es. Settore" style={{ flex: 1 }} value={cx} onChange={e => setCx(e.target.value)} /><Btn onClick={() => { A.addCampo(cx); setCx(''); }}>+ Aggiungi campo</Btn></div></div>
    <div className="card small"><h2>Come funziona</h2>I 4 campi di base bastano per registrare un contatto in pochi secondi. I campi attivati qui diventano obbligatori nella finestra «Nuovo cliente» e nella scheda. Si cambiano senza modificare il codice.</div></div>;
  if (tb === 'sic') body = <div className="grid side2"><div className="card"><h2>Accesso e sessione</h2><div className="grid g3">
    <div className="f"><label>Tentativi prima del blocco</label>{numIn(S.sicurezza.tentativi, v => A.setSic('tentativi', v))}</div><div className="f"><label>Durata del blocco (minuti)</label>{numIn(S.sicurezza.blocco, v => A.setSic('blocco', v))}</div><div className="f"><label>Sessione: minuti di inattività</label>{numIn(S.sicurezza.sessione, v => A.setSic('sessione', v))}</div></div>
    <div className="small mut" style={{ marginTop: 8 }}>Valori decisi: 4 tentativi, sessione di 20 minuti di inattività. Un minuto prima della scadenza compare un avviso con «Resta connesso».</div></div>
    <div className="card"><h2>Account bloccati</h2>{bloccati === null ? <div className="small mut">Caricamento…</div> : bloccati.length ? bloccati.map(b => <div className="chk" key={b.e}>{b.e}<Sp /><Btn cls="sm" onClick={async () => { await A.sblocca(b.e); setBloccati(bloccati.filter(x => x.e !== b.e)); }}>Sblocca</Btn></div>) : <div className="small mut">Nessuno.</div>}</div></div>;
  if (tb === 'inst') { const sc = S.install.scelta, c = COSTI.find(x => x.k === sc), P = sc === 'cloud' ? ['Creazione del server virtuale in Italia', 'Installazione del database PostgreSQL', 'Importazione dei dati da Excel', 'Certificato HTTPS e dominio', 'Backup notturno automatico'] : ['Preparazione del server in sede', 'Installazione del sistema e del database', 'Importazione dei dati da Excel', "Accesso sicuro dall'esterno (VPN)", 'Backup fuori sede'];
    body = <><p className="mut" style={{ marginTop: 0 }}>Il cliente sceglie dove gira il CRM. Il software è lo stesso; cambiano costi e responsabilità.</p><div className="grid g2">{COSTI.map(x =>
      <div key={x.k} className={'opt ' + (sc === x.k ? 'sel' : '')} role="button" tabIndex={0} onClick={() => A.scegliInst(x.k)} onKeyDown={e => e.key === 'Enter' && A.scegliInst(x.k)}>
        <div className="row"><Ic k={x.k === 'cloud' ? 'cloud' : 'server'} style={{ width: 28, height: 28, color: 'var(--acc)' }} /><div><b style={{ fontSize: 16 }}>{x.t}</b><div className="small mut">{x.sub}</div></div></div>
        <table style={{ marginTop: 10 }}><tbody>{x.righe.map(r => <tr key={r[0]}><td className="small">{r[0]}</td><td className="n small"><b>{r[1]}</b></td></tr>)}</tbody></table>
        <div className="small" style={{ marginTop: 8 }}><b>Totale indicativo:</b> {x.tot}</div><div className="small mut" style={{ marginTop: 4 }}>{x.note}</div></div>)}</div>
      <div className="card" style={{ marginTop: 14 }}><div className="row"><h2 style={{ margin: 0 }}>Installazione · {c.t}</h2><Tag t={S.install.stato} c={S.install.stato === 'Completata' ? 'grn' : S.install.stato === 'In corso' ? 'amb' : 'gry'} /><Sp />
        <Btn cls="pri" id="btn-installa" disabled={S.install.stato === 'In corso'} onClick={A.installa}>{S.install.stato === 'Completata' ? 'Reinstalla' : 'Avvia installazione'}</Btn></div>
        <div style={{ marginTop: 10 }}>{P.map((p, k) => <div className="chk" key={p}>{k < S.install.passi ? <span className="ok-i">✓</span> : k === S.install.passi && S.install.stato === 'In corso' ? <span className="tag t-amb">…</span> : <span className="mut">○</span>} {p}</div>)}</div></div></>; }
  if (tb === 'prn') body = <><div className="grid side2"><div className="card p0"><H2pad>Stampanti e dispositivi dell'azienda</H2pad><table className="stack"><thead><tr><th>Stampante</th><th>Sede</th><th>Proprietà</th><th>Contratto</th><th>Scadenza</th><th className="n">Canone</th></tr></thead><tbody>
    {S.stampanti.map((p, i) => <tr key={i}><td><b>{p.n}</b><div className="small mut">{p.conn}</div></td><td>{p.sede}</td><td><Tag t={p.prop} c={p.prop === 'Leasing' ? 'amb' : p.prop === 'Noleggio' ? 'vio' : 'gry'} /></td><td className="small">{p.gest ? p.gest + ' · ' + p.contr : '—'}</td><td>{p.scad ? day(p.scad) : '—'}</td><td className="n">{p.canone ? eur(p.canone) + '/mese' : '—'}</td></tr>)}</tbody></table></div>
    <div className="card"><h2>Collega una stampante</h2><div className="grid g2">{['AirPrint', 'Bluetooth', 'Rete (IP)', 'USB'].map(x => <Btn key={x} onClick={() => A.addPrn(x)}>{x}</Btn>)}</div></div></div>
    <div className="card p0" style={{ marginTop: 14 }}><H2pad right={<><Sp /><Btn cls="sm" onClick={A.nuovoDisp}>+ Aggiungi</Btn></>}>Dispositivi a noleggio o in leasing presso i clienti</H2pad><table className="stack"><thead><tr><th>Cliente</th><th>Dispositivo</th><th>Gestito da</th><th>Scadenza</th><th className="n">Canone</th></tr></thead><tbody>
      {S.dispClienti.map((d, i) => <tr key={i}><td><b>{d.cli}</b></td><td>{d.disp}</td><td>{d.gest}</td><td>{d.scad ? day(d.scad) : '—'}</td><td className="n">{eur(d.canone)}/mese</td></tr>)}</tbody></table></div></>;
  if (tb === 'ute') body = <div className="card p0"><H2pad>Utenti e permessi · cosa vede ogni ruolo</H2pad><div style={{ overflowX: 'auto' }}><table><thead><tr><th>Sezione</th>{Object.keys(ROLES).map(r => <th key={r} className="n">{ROLES[r].split(' ')[0]}</th>)}</tr></thead><tbody>
    {NAV.filter(n => n[0] !== '§').map(n => <tr key={n[0]}><td>{n[1]}</td>{Object.keys(ROLES).map(r => <td key={r} className="n">{n[2] === '*' || n[2].split(' ').includes(r) ? <span className="ok-i">✓</span> : <span className="mut">—</span>}</td>)}</tr>)}</tbody></table></div>
    <div className="small mut" style={{ padding: '8px 14px 12px' }}>I clienti non accedono al gestionale: ricevono preventivi in PDF e aggiornamenti via email.</div></div>;
  if (tb === 'sito') body = <SitoVetrina />;
  return <>{head}{body}</>;
}

/* ---------- registro ---------- */
function Registro() {
  const tb = UI.tabR || 'mod';
  const [acc, setAcc] = useState(null);
  useEffect(() => { if (tb === 'acc') fetch('/api/accessi').then(r => r.json()).then(j => setAcc(j.accessi || [])).catch(() => setAcc([])); }, [tb]);
  return <>
    <Crumb>Registro</Crumb><div className="hrow"><h1>Registro</h1></div>
    <Tabs items={[['mod', 'Modifiche importanti'], ['acc', 'Accessi']]} cur={tb} onPick={t => set('tabR', t)} />
    {tb === 'mod' ? <div className="card p0"><table className="stack"><thead><tr><th>Quando</th><th>Chi</th><th>Cosa</th></tr></thead><tbody>{S.log.length ? S.log.map((l, i) => <tr key={i}><td>{fmt(l.q)}</td><td>{l.u}</td><td>{l.t}</td></tr>) : <tr><td colSpan="3" className="empty">Ancora nessuna modifica.</td></tr>}</tbody></table></div>
      : <div className="card p0"><table className="stack"><thead><tr><th>Data e ora</th><th>Account</th><th>Esito</th><th>Dispositivo</th></tr></thead><tbody>
        {acc === null ? <tr><td colSpan="4" className="empty">Caricamento…</td></tr> : acc.length ? acc.map((a, i) => <tr key={i}><td>{new Date(a.q).toLocaleString('it-IT')}</td><td>{a.e}</td><td><Tag t={a.esito} c={a.esito === 'Riuscito' ? 'grn' : a.esito.startsWith('Sessione') || a.esito === 'Uscita' ? 'gry' : 'red'} /></td><td className="small">{a.dev}</td></tr>) : <tr><td colSpan="4" className="empty">Nessun accesso registrato.</td></tr>}</tbody></table></div>}</>;
}

export const V = { dash: Dash, clienti: Clienti, richieste: Richieste, trattative: Trattative, calendario: Calendario, preventivi: Preventivi, catalogo: Catalogo, ordini: Ordini, magazzini: Magazzini, spedizioni: Spedizioni, fornitori: Fornitori, assemblaggio: Assemblaggio, centralino: Centralino, integrazioni: Integrazioni, fatturazione: Fatturazione, impostazioni: Impostazioni, registro: Registro, lavoro: Lavoro, interventi: Interventi };
