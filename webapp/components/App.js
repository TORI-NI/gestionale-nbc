'use client';
/* Guscio dell'app: avvio, accesso, menu laterale, intestazione, finestre, avvisi, demo guidata e stampa */
import { useEffect, useState } from 'react';
import { S, UI, useStore, commit, loadData, loadUI, persist, saveNow } from '@/lib/store';
import { setUsers } from '@/lib/users';
import { seed, U, ME, R, CL, can, day, pad, NAV, ROLES, USERS, SEXC, totals, eur, fmt } from '@/lib/core';
import { Ic, Av, Art, Btn, Tag, STag, Kpi, Sp, Stepper, Portale, DdtDoc, Modal } from './ui';
import { A, go, toast, openModal, closeM, ChatBox } from './actions';
import { V } from './views';
import { Tour } from './tour';
import { Home } from './home';

const mmss = s => pad(Math.floor(s / 60), 2) + ':' + pad(s % 60, 2);
const sessLeft = () => Math.max(0, (S?.sicurezza?.sessione || 20) * 60 - Math.floor((Date.now() - UI.sessLast) / 1000));

export default function App() {
  const [ready, setReady] = useState(false);
  useStore();

  /* avvio: sessione dal server, poi i dati (database o browser) */
  useEffect(() => {
    (async () => {
      loadUI();
      UI.auth = { msg: '', msgK: 'a-red', lastEmail: '' };
      try {
        const r = await fetch('/api/session', { cache: 'no-store' }); const j = await r.json();
        setUsers(j.users); UI.me = j.user; UI.demo = j.demo;
      } catch (e) {}
      await loadData(seed);
      persist.onConflict = () => toast('Dati aggiornati da un collega: ho caricato la versione più recente');
      UI.sessLast = Date.now();
      setReady(true); commit({ save: false });
    })();
  }, []);

  /* sessione: conto alla rovescia, avviso a 1 minuto, uscita a 0 */
  useEffect(() => {
    if (!ready) return;
    let lastPing = Date.now();
    const act = () => { if (UI.me && sessLeft() > 60) { UI.sessLast = Date.now(); UI.warned = false; if (Date.now() - lastPing > 60000) { lastPing = Date.now(); fetch('/api/session', { method: 'POST' }).catch(() => {}); } } };
    const evs = ['click', 'keydown', 'input', 'touchstart'];
    evs.forEach(ev => document.addEventListener(ev, act, true));
    const iv = setInterval(() => {
      if (!UI.me) return;
      const l = sessLeft();
      if (l <= 60 && !UI.warned && UI.tourI < 0) { UI.warned = true; openModal(SessM); }
      if (l === 0) { A.logout(`Sessione scaduta dopo ${S.sicurezza.sessione} minuti di inattività: accedi di nuovo.`, 'a-amb'); }
    }, 1000);
    const onKey = e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && UI.me) { e.preventDefault(); A.pal(); }
      if (e.key === 'Escape' && UI.modal) closeM();
    };
    document.addEventListener('keydown', onKey);
    const after = () => { document.body.classList.remove('printing'); UI.print = null; commit({ save: false }); };
    window.addEventListener('afterprint', after);
    const unload = () => saveNow();
    window.addEventListener('beforeunload', unload);
    return () => { evs.forEach(ev => document.removeEventListener(ev, act, true)); clearInterval(iv); document.removeEventListener('keydown', onKey); window.removeEventListener('afterprint', after); window.removeEventListener('beforeunload', unload); };
  }, [ready]);

  useEffect(() => { document.documentElement.dataset.theme = UI.theme || 'light'; });

  if (!ready || !S) return <div className="login"><div className="brand"><div className="logo" style={{ padding: 0 }}><i>BD</i><div>Bitrova Demo<small>Gestionale</small></div></div></div><div className="form"><div className="mut">Caricamento…</div></div></div>;

  const M = UI.modal;
  return <>
    <div id="root">{UI.me && !UI.sito ? <Shell /> : UI.page === 'login' && !UI.me ? <Login /> : <Home />}</div>
    <div id="modal">{M && <M.C {...M.p} />}</div>
    <div id="toast">{UI.toasts.map(t => <div key={t.id}><span>{t.t}</span></div>)}</div>
    <div id="print">{UI.print?.kind === 'pv' && <Portale p={S.preventivi.find(p => p.id === UI.print.id)} />}{UI.print?.kind === 'ddt' && <DdtDoc d={S.ddt.find(d => d.num === UI.print.num)} />}</div>
    <canvas id="confetti" width="0" height="0" />
    <Tour />
  </>;
}

function SessM() {
  return <Modal title="Sessione in scadenza" foot={<Btn cls="pri" id="btn-resta" onClick={A.resta}>Resta connesso</Btn>}>Per sicurezza la sessione si chiude dopo {S.sicurezza.sessione} minuti di inattività. Tra meno di un minuto dovrai accedere di nuovo.</Modal>;
}
function SessPill() {
  const [, t] = useState(0);
  useEffect(() => { const iv = setInterval(() => t(x => x + 1), 1000); return () => clearInterval(iv); }, []);
  const l = sessLeft();
  return <span className={'sess ' + (l <= 120 ? 'low' : '')} id="sess" title={`La sessione scade dopo ${S.sicurezza.sessione} minuti di inattività`}><Ic k="lock" style={{ width: 12, height: 12, verticalAlign: -1 }} /> {mmss(l)}</span>;
}

/* ---------- accesso dello staff ---------- */
function Login() {
  const [e, setE] = useState(UI.auth.lastEmail || 'n.bartoli@demo.it'), [p, setP] = useState('');
  const sub = ev => { ev.preventDefault(); A.login(e, p); };
  return <div className="login"><div className="brand"><div className="logo" style={{ padding: 0 }}><i>BD</i><div>Bitrova Demo<small>Gestionale</small></div></div>
    <div><h1>Dal primo contatto alla consegna, in un'unica scheda.</h1><p>Clienti, preventivi, ordini, magazzini, corrieri e centralino AI. Ogni ruolo vede solo ciò che gli serve.</p></div>
    <div style={{ width: 'min(420px,90%)', opacity: 0.9 }}><Art /></div><div className="small" style={{ color: '#9cc6f2' }}>{UI.demo ? 'Ambiente dimostrativo · dati di esempio' : 'Gestionale Bitrova Demo S.r.l.'}</div></div>
    <div className="form"><form className="box" onSubmit={sub}><h1 style={{ marginBottom: 6 }}>Accedi</h1>
      <p className="mut small" style={{ margin: '0 0 16px' }}>Credenziali personali. Dopo {S.sicurezza.tentativi} tentativi falliti l'account si blocca per {S.sicurezza.blocco} minuti; la sessione scade dopo {S.sicurezza.sessione} minuti di inattività.</p>
      {UI.auth.msg && <div className={'alert ' + (UI.auth.msgK || 'a-red')}>{UI.auth.msg}</div>}
      <div className="f"><label htmlFor="lg-e">Email</label><input className="in" id="lg-e" autoComplete="username" value={e} onChange={x => setE(x.target.value)} /></div>
      <div className="f" style={{ marginTop: 10 }}><label htmlFor="lg-p">Password</label><input className="in" id="lg-p" type="password" autoComplete="current-password" placeholder={UI.demo ? 'Per la demo: demo' : ''} value={p} onChange={x => setP(x.target.value)} /></div>
      <button type="submit" className="btn pri" style={{ width: '100%', justifyContent: 'center', height: 42, marginTop: 14 }} id="btn-login">Accedi</button>
      <Btn id="btn-torna-home" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }} onClick={() => { UI.page = 'home'; UI.dopoLogin = null; UI.auth.msg = ''; commit({ save: false }); }}>← Torna alla home</Btn>
      {UI.demo && <><div className="small mut" style={{ margin: '16px 0 6px' }}>Accesso rapido demo (password: demo)</div>
        <div className="chips">{USERS.map(u => <button type="button" key={u.id} className="chip" onClick={() => { setE(u.e); setP('demo'); A.login(u.e, 'demo'); }}>{u.n} · {ROLES[u.r].split(' ')[0]}</button>)}</div></>}</form></div></div>;
}

/* ---------- struttura principale ---------- */
function Shell() {
  const unread = S.avvisi.filter(a => a.to === UI.me && !a.letto).length;
  const badge = { preventivi: S.preventivi.filter(p => p.stato === 'In approvazione').length, fatturazione: S.docs.filter(d => d.stato === 'Da trasmettere').length, spedizioni: S.sped.filter(s => SEXC.includes(s.stato) || s.pend).length, richieste: S.richieste.filter(r => r.stato === 'Da validare').length };
  if (!can(UI.view)) { UI.view = 'dash'; UI.sel = null; }
  const View = V[UI.view] || V.dash, key = UI.view + (UI.sel || ''), fade = UI.lastView !== key;
  UI.lastView = key;
  return <><div className="app">
    <nav className="side" aria-label="Menu"><div className="logo"><i>BD</i><div>Bitrova Demo<small>Gestionale{UI.demo && <span className="demo-b" title="Ambiente dimostrativo: tutti i dati sono inventati">DEMO</span>}</small></div></div>
      {NAV.map((n, i) => n[0] === '§' ? <div key={i} className="sec">{n[1]}</div> : can(n[0]) && <button type="button" key={n[0]} className={UI.view === n[0] ? 'on' : ''} id={'nav-' + n[0]} onClick={() => go(n[0])}><Ic k={n[0]} />{n[1]}{badge[n[0]] > 0 && <span className="cnt">{badge[n[0]]}</span>}</button>)}
      <div className="foot"><Ic k="lock" style={{ width: 14, height: 14, verticalAlign: -2 }} /> {ME().n} · {ROLES[R()]}<br />
        <a href="#" style={{ color: '#9cc6f2' }} onClick={e => { e.preventDefault(); UI.sito = true; commit({ save: false }); window.scrollTo(0, 0); }}>Home</a> · <a href="#" style={{ color: '#9cc6f2' }} onClick={e => { e.preventDefault(); A.logout(); }}>Esci</a></div></nav>
    <div><header className="top">
      <div className="search" id="searchbox" role="button" tabIndex={0} onClick={A.pal} onKeyDown={e => e.key === 'Enter' && A.pal()}><Ic k="search" />Cerca cliente, preventivo, ordine, tracking…<kbd>⌘K</kbd></div><Sp />
      <SessPill />
      {['admin', 'comm', 'acc'].includes(R()) && <Btn cls="pri" id="btn-nuovo" onClick={A.nuovoCli}>+ Nuovo cliente</Btn>}
      <Btn id="btn-tour" title="Demo guidata" onClick={A.tour}><Ic k="play" /> Demo guidata</Btn>
      <Btn cls="icn" aria-label="Tema chiaro o scuro" title="Tema" onClick={A.theme}><Ic k={UI.theme === 'dark' ? 'sun' : 'moon'} /></Btn>
      <Btn cls="bell icn" id="btn-avvisi" aria-label="Avvisi" onClick={A.avvisi}><Ic k="bell" />{unread > 0 && <b>{unread}</b>}</Btn>
      {UI.demo ? <label className="who" title="Solo nella demo: cambia utente senza password"><Av id={UI.me} />
        <select id="sel-user" aria-label="Demo: entra come" value={UI.me} onChange={e => A.switchUser(e.target.value)}>{USERS.map(u => <option key={u.id} value={u.id}>{u.n} · {ROLES[u.r]}</option>)}</select></label>
        : <span className="who"><Av id={UI.me} /><span>{ME().n}</span></span>}
    </header>
      <main className={'main ' + (fade ? 'fade' : '')} id="main"><View key={key} /></main></div></div>
    <nav className="bnav" aria-label="Menu rapido">{NAV.filter(n => n[0] !== '§' && can(n[0])).slice(0, 4).map(n => <button type="button" key={n[0]} className={UI.view === n[0] ? 'on' : ''} onClick={() => go(n[0])}><Ic k={n[0]} />{n[1].split(' ')[0]}</button>)}<button type="button" onClick={A.menu}><Ic k="menu" />Altro</button></nav>
  </>;
}

