'use client';
/* Azioni del gestionale: ogni funzione modifica i dati (S) o la schermata (UI) e poi chiama commit().
   Le finestre (modali) sono componenti React che raccolgono i dati e richiamano queste azioni. */
import { useEffect, useRef, useState } from 'react';
import { S, UI, commit, setS, resetData, saveNow, riprendiDopoLogin } from '@/lib/store';
import { setUsers } from '@/lib/users';
import {
  seed, U, ME, R, CL, IT, can, log, notify, nextId, pad, eur, fmt, day, iso, addD, now, clk, hhmm, rid,
  SEDI, SEDE_IND, LISTINI, NAV, CORRIERI, SST, SEXC, FASI, NB, USERS, ROLES,
  totals, motivi, piano, fabbisogno, pronto, recurring, price, libero, riservato, serFake, sugg, trackLink,
  pivaOk, sdiOk, mailOk, norm, consenso, prossimo, quando, frase,
} from '@/lib/core';
import { Modal, Inp, Sel, Box, Btn, Tag, STag, Ic, Portale, DdtDoc, Stepper, vals, xesc, Sp, Empty } from './ui';

/* ---------- schermata ---------- */
export function toast(t) {
  const id = Math.random();
  UI.toasts = [...UI.toasts.slice(-1), { id, t }];
  commit({ save: false });
  setTimeout(() => { UI.toasts = UI.toasts.filter(x => x.id !== id); commit({ save: false }); }, 4200);
}
export function go(v, sel = null, tab = 'dati') {
  UI.view = v; UI.sel = sel; UI.tab = tab; commit();
  if (typeof window !== 'undefined') window.scrollTo(0, 0);
}
export const openModal = (C, p = {}) => { UI.modal = { C, p }; commit({ save: false }); };
export const closeM = () => { UI.modal = null; commit({ save: false }); };
const render = () => commit();
const opts = list => S.clienti.filter(c => !c.disatt).map(c => [c.id, c.nome]);
const staff = () => USERS.map(u => [u.id, u.n + ' · ' + ROLES[u.r]]);
const curPv = () => S.preventivi.find(p => p.id === UI.sel);
const Annulla = () => <Btn onClick={closeM}>Annulla</Btn>;

export function download(name, txt, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type })); a.download = name;
  document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
export function printDoc(doc) {
  UI.print = doc; commit({ save: false });
  document.body.classList.add('printing');
  setTimeout(() => window.print(), 80);
}
export function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cv = document.getElementById('confetti'), cx = cv.getContext('2d'); cv.width = innerWidth; cv.height = innerHeight;
  const C = ['#3b82c4', '#2ec4b6', '#f0b44a', '#2e9d5b', '#7a4cc2', '#d64545'];
  const P = Array.from({ length: 140 }, () => ({ x: innerWidth / 2 + (Math.random() - 0.5) * 200, y: innerHeight / 3, vx: (Math.random() - 0.5) * 12, vy: -Math.random() * 10 - 4, r: Math.random() * 6 + 3, c: C[Math.floor(Math.random() * 6)], a: Math.random() * 6 }));
  let f = 0;
  (function fr() { cx.clearRect(0, 0, cv.width, cv.height); P.forEach(p => { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.a += 0.2; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c; cx.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2); cx.restore(); }); if (++f < 110) requestAnimationFrame(fr); else cx.clearRect(0, 0, cv.width, cv.height); })();
}

export const A = {};

/* ---------- generali ---------- */
A.theme = () => { UI.theme = UI.theme === 'dark' ? 'light' : 'dark'; commit({ save: false }); };
A.reset = () => openModal(ResetM);
function ResetM() {
  return <Modal title="Ripristinare la demo?" foot={<><Annulla /><Btn cls="pri" id="btn-doreset" onClick={A.doReset}>Ripristina</Btn></>}>Tutti i dati tornano all'esempio iniziale.</Modal>;
}
A.doReset = async () => { UI.modal = null; await resetData(seed); toast('Demo ripristinata'); };
A.avvisi = () => { S.avvisi.filter(a => a.to === UI.me).forEach(a => (a.letto = true)); openModal(AvvisiM); render(); };
function AvvisiM() {
  const L = S.avvisi.filter(a => a.to === UI.me);
  return <Modal title="Avvisi">{L.length ? L.map(a => <div className="chk" key={a.id}><span className="small mut">{fmt(a.q)}</span><span style={{ flex: 1 }}>{a.t}</span>
    {a.go && can(a.go[0]) && <Btn cls="sm" onClick={() => { closeM(); go(a.go[0], a.go[1] || null); }}>Apri</Btn>}</div>) : <Empty>Nessun avviso.</Empty>}</Modal>;
}
A.menu = () => openModal(MenuM);
function MenuM() {
  return <Modal title="Menu"><div className="grid g2">{NAV.filter(n => n[0] !== '§' && can(n[0])).map(n =>
    <Btn key={n[0]} style={{ justifyContent: 'flex-start', height: 44 }} onClick={() => { closeM(); go(n[0]); }}><Ic k={n[0]} /> {n[1]}</Btn>)}</div></Modal>;
}

/* ---------- accesso e sessione ---------- */
A.login = async (email, pwd) => {
  const e = String(email || '').trim().toLowerCase();
  UI.auth.lastEmail = e;
  try {
    const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: e, password: pwd }) });
    const j = await r.json();
    if (!j.ok) {
      UI.auth.msg = j.msg; UI.auth.msgK = 'a-red';
      if (j.locked) notify('nb', `Account ${e} bloccato dopo ${S.sicurezza.tentativi} tentativi falliti`, ['impostazioni']);
      return render();
    }
    setUsers(j.users);
    await riprendiDopoLogin(seed);
    UI.me = j.user; UI.auth.msg = ''; UI.view = 'dash'; UI.sel = null; UI.sessLast = Date.now(); UI.warned = false; UI.sito = false;
    const dopo = UI.dopoLogin; UI.dopoLogin = null;
    if (dopo === 'nuovo-int' || dopo === 'interventi') {
      if (can('interventi')) { UI.view = 'interventi'; UI.apriNuovoInt = dopo === 'nuovo-int'; }
      else toast("Il tuo ruolo non gestisce gli interventi: chiedi a un tecnico o all'accettazione");
    }
    render(); toast('Benvenuto, ' + U(j.user).n);
  } catch (err) { UI.auth.msg = 'Server non raggiungibile: riprova tra poco.'; UI.auth.msgK = 'a-red'; render(); }
};
A.logout = async (why = 'Uscita', k = 'a-blu') => {
  await saveNow();
  try { await fetch('/api/auth/logout', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ why: why === 'Uscita' ? 'uscita' : 'scaduta' }) }); } catch (e) {}
  UI.me = null; UI.page = 'login'; UI.auth.msg = why === 'Uscita' ? 'Sei uscito dal CRM.' : why; UI.auth.msgK = k; UI.modal = null; UI.tourI = -1; UI.warned = false;
  commit({ save: false });
};
A.resta = () => { UI.sessLast = Date.now(); UI.warned = false; fetch('/api/session', { method: 'POST' }).catch(() => {}); closeM(); };
A.switchUser = async id => {
  const r = await fetch('/api/auth/switch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }).catch(() => null);
  if (!r?.ok) return toast('Cambio utente non riuscito');
  asUser(id); UI.view = 'dash'; UI.sel = null; render(); toast('Ora sei ' + ME().n + ' · ' + ROLES[R()]);
};
/* nella demo guidata si cambia utente senza passare dal server; il cookie resta quello di chi ha avviato la demo */
export const asUser = id => { UI.me = id; UI.sessLast = Date.now(); };

A.go2chat = () => openModal(ChatM);
function ChatM() { return <Modal title="Assistente NB" wide><ChatBox full={false} /></Modal>; }

/* ---------- clienti ---------- */
A.nuovoCli = () => openModal(NuovoCliM);
function NuovoCliM() {
  const x = S.campi;
  const [dup, setDup] = useState(null), [err, setErr] = useState('');
  const ref = useRef();
  const check = () => {
    const f = new FormData(ref.current.closest('form'));
    const t = norm(f.get('tel')), e = norm(f.get('email')), p = norm(f.get('piva')), n = norm(f.get('nome'));
    setDup(S.clienti.find(c => (t.length > 5 && norm(c.tel) === t) || (e.length > 5 && norm(c.email) === e) || (p.length > 8 && norm(c.piva) === p) || (n.length > 4 && norm(c.nome).startsWith(n))) || null);
  };
  const submit = e => {
    const v = vals(e), err = [], g = k => String(v[k] || '').trim();
    if (!g('nome')) err.push('nome'); if (!g('tel')) err.push('telefono'); if (!mailOk(g('email'))) err.push('email valida');
    if (x.piva && g('tipo') === 'Azienda' && !pivaOk(g('piva'))) err.push('partita IVA valida');
    if (x.cf && !g('cf')) err.push('codice fiscale'); if (x.ind && !g('ind')) err.push('indirizzo'); if (x.sdipec && !g('sdi')) err.push('SDI o PEC');
    (S.campiExtra || []).forEach((f, k) => { if (!g('x' + k)) err.push(f.toLowerCase()); });
    if (g('piva') && !pivaOk(g('piva'))) err.push('partita IVA corretta (cifra di controllo)');
    if (err.length) return setErr('Mancano: ' + err.join(', ') + '.');
    A.salvaCli(Object.fromEntries(Object.keys(v).map(k => [k, g(k)])));
  };
  return (
    <Modal title="Nuovo cliente rapido" onSubmit={submit} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvacli">Salva e crea richiesta</Btn></>}>
      <div className="grid g2" ref={ref} onInput={check}>
        <Sel l="Tipo" name="tipo" opts={['Azienda', 'Privato']} />
        <Sel l="Canale di provenienza *" name="canale" opts={['Telefono', 'Email', 'WhatsApp', 'Sito web', 'Banco', 'Visita']} />
        <Inp l="Nome o ragione sociale *" name="nome" /><Inp l="Telefono *" name="tel" /><Inp l="Email *" name="email" /><Inp l={'Partita IVA' + (x.piva ? ' *' : '')} name="piva" />
        {x.cf && <Inp l="Codice fiscale *" name="cf" />}{x.ind && <Inp l="Indirizzo *" name="ind" />}{x.sdipec && <Inp l="Codice SDI o PEC *" name="sdi" />}
        {(S.campiExtra || []).map((f, k) => <Inp key={k} l={f + ' *'} name={'x' + k} />)}
      </div>
      <div id="dup" style={{ marginTop: 10 }}>
        {err && <div className="alert a-red">{err}</div>}
        {dup && <div className="alert a-amb"><span style={{ flex: 1 }}><b>Possibile scheda esistente:</b> {dup.nome} · {dup.tel} · responsabile {U(dup.resp).n}</span><Btn cls="sm" id="btn-apridup" onClick={() => { closeM(); go('clienti', dup.id); }}>Apri scheda</Btn></div>}
      </div>
      <div className="f"><label htmlFor="nota">Nota sulla richiesta</label><textarea className="in" id="nota" name="nota" /></div>
      <div className="small mut" style={{ marginTop: 6 }}>* obbligatori. I campi aggiuntivi si attivano in Impostazioni › Campi obbligatori.</div>
    </Modal>
  );
}
A.salvaCli = v => {
  const id = 'C' + (S.clienti.length + 1), tipo = v.tipo, sdi = v.sdi || '';
  const resp = R() === 'comm' ? UI.me : 'mb';
  S.clienti.push({ id, cod: 'CL-' + pad(++S.seq.CL, 5), tipo, nome: v.nome, piva: v.piva || '', cf: v.cf || '', tel: v.tel, email: v.email.toLowerCase(), sdi: sdiOk(sdi) ? sdi.toUpperCase() : '', pec: mailOk(sdi) ? sdi : '', listino: tipo === 'Privato' ? 'Privati' : 'Aziende B', resp, canale: v.canale, ind: v.ind || '', ref: [], cons: [], com: [], st: [[now(), 'Cliente creato da ' + v.canale, ME().n]] });
  const r = nextId('R', 'R-2026-');
  S.richieste.unshift({ id: r, cli: id, titolo: v.nota || 'Nuova richiesta', canale: v.canale, stato: 'Assegnata', resp, descr: v.nota });
  notify('mb', `Nuova richiesta ${r} da ${v.nome}`, ['richieste']); UI.modal = null; toast(`Cliente e richiesta ${r} creati e assegnati`); go('clienti', id);
};
A.setCli = (f, raw) => {
  const c = CL(UI.sel), old = c[f]; let v = String(raw).trim(); if (f === 'sdi') v = v.toUpperCase();
  if (old === v) return;
  c[f] = v;
  if (['listino', 'resp', 'sdi', 'pec', 'piva', 'cf'].includes(f)) log(`${c.nome}: ${f} da «${old || '—'}» a «${v}»`);
  if (f === 'piva' && v && !pivaOk(v)) toast('Partita IVA non valida: controlla la cifra di controllo');
  if (f === 'sdi' && v && !sdiOk(v)) toast('Il codice SDI deve avere 7 caratteri');
  render();
};
A.sito = () => {
  const id = 'C' + (S.clienti.length + 1), r = nextId('R', 'R-2026-');
  S.clienti.push({ id, cod: 'CL-' + pad(++S.seq.CL, 5), tipo: 'Azienda', nome: 'Ottica Demo Snc', piva: '00000000042', cf: '', tel: '000 000 0007', email: 'info.otticademo@esempio.it', sdi: '', pec: '', listino: 'Aziende B', resp: '', canale: 'Sito web', ind: '', daValidare: true, ref: [], cons: [{ tipo: 'Servizio e preventivi', stato: 'Concesso', mod: 'Modulo web', q: now(), chi: 'Sito web' }], com: [[now(), 'Sito web', '«Vorremmo 2 PC per il negozio e una stampante»', 'Sito web']], st: [[now(), 'Contatto creato dal modulo del sito (controllo antispam superato)', 'Sito web']] });
  S.richieste.unshift({ id: r, cli: id, titolo: '2 PC per negozio e stampante', canale: 'Sito web', stato: 'Da validare', resp: '', descr: 'Richiesta arrivata dal modulo del sito.' });
  ['ac', 'rg'].forEach(u => notify(u, `Nuova richiesta dal sito da validare: ${r}`, ['richieste'])); UI.fR = 'Da validare'; toast(`Il sito ha inviato ${r}: è «da validare»`); render();
};
A.valida = rId => openModal(ValidaM, { rId });
function ValidaM({ rId }) {
  const r = S.richieste.find(x => x.id === rId), c = CL(r.cli);
  return <Modal title={'Valida la richiesta ' + r.id} onSubmit={e => A.doValida(rId, vals(e).to)} foot={<><Annulla /><Btn type="submit" cls="ok" id="btn-dovalida">Valida e assegna</Btn></>}>
    <p className="small" style={{ marginTop: 0 }}><b>{c.nome}</b> · {c.tel} · {c.email}<br />{r.titolo}</p>
    <Sel l="Assegna a" name="to" opts={USERS.filter(u => ['comm', 'admin'].includes(u.r)).map(u => [u.id, u.n])} cur="mb" /></Modal>;
}
A.doValida = (rId, to) => {
  const r = S.richieste.find(x => x.id === rId), c = CL(r.cli);
  r.stato = 'Assegnata'; r.resp = to; delete c.daValidare; c.resp = to; c.st.push([now(), 'Richiesta dal sito validata e assegnata a ' + U(to).n, ME().n]);
  notify(to, `Richiesta ${r.id} assegnata a te`, ['richieste']); UI.modal = null; UI.fR = 'Aperte'; toast('Richiesta validata: il cliente è «da completare»'); render();
};
A.scarta = rId => openModal(MotivoM, { title: 'Scarta la richiesta', ph: 'Messaggio pubblicitario', btn: 'Scarta', cls: 'dang', fn: m => A.doScarta(rId, m) });
function MotivoM({ title, ph = '', btn, cls, fn, req = true, label = 'Motivo (obbligatorio)', intro }) {
  return <Modal title={title} onSubmit={e => { const m = String(vals(e).m || '').trim(); if (req && !m) return toast('Scrivi il motivo'); fn(m); }} foot={<><Annulla /><Btn type="submit" cls={cls}>{btn}</Btn></>}>
    {intro}<Inp l={label} name="m" v={ph} /></Modal>;
}
A.doScarta = (rId, m) => {
  const r = S.richieste.find(x => x.id === rId); r.stato = 'Scartata'; r.descr = 'Scartata: ' + m; const c = CL(r.cli);
  if (c.daValidare) { c.disatt = { q: now(), motivo: 'Richiesta dal sito scartata: ' + m, chi: ME().n }; delete c.daValidare; }
  UI.modal = null; toast('Richiesta scartata'); render();
};
A.converti = rId => {
  const r = S.richieste.find(x => x.id === rId); r.stato = 'Convertita'; const c = CL(r.cli);
  if (!S.trattative.find(t => t.cli === r.cli && !['vinta', 'persa'].includes(t.fase))) S.trattative.push({ id: 'T' + (S.trattative.length + 9), cli: r.cli, titolo: r.titolo, fase: 'valutazione', val: 0, resp: r.resp || UI.me, rich: r.id, next: 'Preparare il preventivo', quando: iso(addD(clk(), 2)) });
  c.st.push([now(), `Richiesta ${r.id} convertita in trattativa`, ME().n]); toast('Richiesta convertita: la trattativa è nel kanban'); render();
};
A.chiudiRich = rId => { const r = S.richieste.find(x => x.id === rId); r.stato = 'Chiusa'; CL(r.cli).st.push([now(), `Richiesta ${r.id} chiusa come informativa`, ME().n]); toast('Richiesta chiusa'); render(); };
A.disattiva = () => {
  const c = CL(UI.sel);
  const ap = [...S.trattative.filter(t => t.cli === c.id && !['vinta', 'persa'].includes(t.fase)).map(t => 'Trattativa: ' + t.titolo), ...S.ordini.filter(o => o.cli === c.id && o.stato !== 'Consegnato' && o.id !== 'OC-399').map(o => 'Ordine ' + o.id), ...S.docs.filter(d => d.cli === c.id && d.stato !== 'Registrato').map(d => 'Documento ' + d.rif)];
  if (ap.length) return openModal(() => <Modal title={'Non è possibile eliminare ' + c.nome} foot={<Btn onClick={closeM}>Ho capito</Btn>}><div className="alert a-red">Ci sono pratiche aperte da chiudere prima:</div>{ap.map(x => <div className="chk" key={x}>• {x}</div>)}</Modal>);
  openModal(MotivoM, { title: 'Eliminare ' + c.nome + " dall'anagrafica?", btn: 'Conferma', cls: 'dang', fn: A.doDisatt, intro: <p className="small" style={{ marginTop: 0 }}>Il cliente non viene cancellato fisicamente: non sarà più selezionabile, ma i suoi dati restano nei preventivi, ordini e documenti già prodotti.</p> });
};
A.doDisatt = m => { const c = CL(UI.sel); c.disatt = { q: now(), motivo: m, chi: ME().n }; c.st.push([now(), "Eliminato dall'anagrafica (disattivato): " + m, ME().n]); log(`${c.nome} disattivato: ${m}`); UI.modal = null; toast('Cliente disattivato, storico conservato'); render(); };
A.riattiva = () => { const c = CL(UI.sel); delete c.disatt; log(`${c.nome} riattivato`); toast('Cliente riattivato'); render(); };
A.nuovoCons = () => openModal(ConsM);
function ConsM() {
  return <Modal title="Registra consenso" onSubmit={e => A.salvaCons(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri">Registra</Btn></>}><div className="grid g3">
    <Sel l="Trattamento" name="tipo" opts={['Servizio e preventivi', 'Comunicazioni commerciali email', 'Messaggi WhatsApp', 'Newsletter']} />
    <Sel l="Stato" name="stato" opts={['Concesso', 'Negato', 'Revocato']} />
    <Sel l="Modalità" name="mod" opts={['Informativa inviata', 'Firma su preventivo', 'Conferma scritta', 'Modulo web', 'Email']} /></div></Modal>;
}
A.salvaCons = v => { const c = CL(UI.sel); c.cons.push({ tipo: v.tipo, stato: v.stato, mod: v.mod, q: now(), chi: ME().n }); c.st.push([now(), `Consenso «${v.tipo}»: ${v.stato}`, ME().n]); UI.modal = null; toast('Consenso registrato con data e autore'); render(); };
A.msg = k => {
  const c = CL(UI.sel);
  if (k === 'WhatsApp' && !consenso(c, 'Messaggi WhatsApp')) return openModal(() => <Modal title="Invio bloccato" foot={<Btn onClick={closeM}>Chiudi</Btn>}><div className="alert a-red">{c.nome} non ha dato il consenso ai messaggi WhatsApp. Registralo nella tab «Privacy e consensi» oppure usa un altro canale.</div></Modal>);
  openModal(() => <Modal title={k + ' a ' + c.nome} onSubmit={e => A.doMsg(k, vals(e).t)} foot={<><Annulla /><Btn type="submit" cls="pri">Invia</Btn></>}><textarea className="in" name="t" style={{ height: 100 }} defaultValue="Buongiorno, le scrivo per…" /></Modal>);
};
A.doMsg = (k, t) => { const c = CL(UI.sel); c.com.push([now(), k, t, ME().n]); UI.modal = null; toast(`${k} registrato nella cronologia (nella demo non parte nulla)`); render(); };
A.nuovoRef = () => openModal(RefM);
function RefM() {
  return <Modal title="Nuovo referente" onSubmit={e => A.salvaRef(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvaref">Aggiungi</Btn></>}><div className="grid g2">
    <Inp l="Nome e cognome *" name="n" /><Inp l="Ruolo" name="r" v="Amministrazione" /><Inp l="Telefono" name="t" /><Inp l="Email" name="e" /></div></Modal>;
}
A.salvaRef = v => {
  if (!v.n.trim()) return toast('Serve il nome'); if (!v.t.trim() && !v.e.trim()) return toast('Serve almeno un recapito');
  const c = CL(UI.sel); c.ref.push([v.n, v.r, v.t, v.e]); c.st.push([now(), 'Aggiunto referente ' + v.n, ME().n]); UI.modal = null; toast('Referente aggiunto'); render();
};
A.addNota = t => { t = t.trim(); if (!t) return; CL(UI.sel).st.push([now(), 'Nota: ' + t, ME().n]); toast('Nota salvata nello storico'); render(); };

/* ---------- richieste, trattative, appuntamenti ---------- */
A.nuovaRich = c => openModal(RichM, { c });
function RichM({ c }) {
  return <Modal title="Nuova richiesta" onSubmit={e => A.salvaRich(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvarich">Crea richiesta</Btn></>}>
    <div className="grid g2"><Sel l="Cliente" name="cli" opts={opts()} cur={c || UI.sel} /><Sel l="Canale" name="can" opts={['Telefono', 'Email', 'WhatsApp', 'Sito web', 'Banco']} />
      <Inp l="Oggetto *" name="tit" /><Sel l="Priorità" name="prio" opts={['Normale', 'Urgente']} />
      <Sel l="Assegna a" name="resp" opts={staff().filter(x => ['admin', 'comm', 'acc'].includes(U(x[0]).r))} cur="mb" /></div>
    <div className="f" style={{ marginTop: 10 }}><label htmlFor="des">Descrizione</label><textarea className="in" id="des" name="des" /></div></Modal>;
}
A.salvaRich = v => {
  if (!v.tit.trim()) return toast("Scrivi l'oggetto della richiesta");
  const id = nextId('R', 'R-2026-');
  S.richieste.unshift({ id, cli: v.cli, titolo: v.tit, canale: v.can, prio: v.prio, stato: 'Assegnata', resp: v.resp, descr: v.des });
  CL(v.cli).st.push([now(), `Richiesta ${id}: ${v.tit} (${v.can})`, ME().n]); notify(v.resp, `Nuova richiesta ${id}: ${v.tit}`, ['richieste']);
  UI.modal = null; UI.fR = 'Aperte'; toast(`Richiesta ${id} creata`); go('richieste');
};
A.nuovaTratt = c => openModal(TrattM, { c });
function TrattM({ c }) {
  return <Modal title="Nuova trattativa" onSubmit={e => A.salvaTratt(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvatratt">Crea trattativa</Btn></>}><div className="grid g2">
    <Sel l="Cliente" name="cli" opts={opts()} cur={c || UI.sel} /><Inp l="Oggetto *" name="tit" /><Inp l="Valore stimato €" name="val" v="2500" t="number" />
    <Sel l="Probabilità" name="prob" opts={['10', '30', '50', '70', '90']} cur="50" /><Sel l="Fase" name="fase" opts={FASI.slice(0, 4)} cur="contatto" />
    <Sel l="Responsabile" name="resp" opts={staff().filter(x => ['admin', 'comm'].includes(U(x[0]).r))} cur={UI.me === 'nb' ? 'mb' : UI.me} />
    <Inp l="Prossima azione *" name="next" v="Chiamare per fissare un incontro" /><Inp l="Entro il *" name="q" v="2026-11-24" t="date" /></div></Modal>;
}
A.salvaTratt = v => {
  if (!v.tit.trim() || !v.next.trim() || !v.q) return toast('Oggetto, prossima azione e data sono obbligatori');
  const id = 'T' + (Date.now() % 100000);
  S.trattative.push({ id, cli: v.cli, titolo: v.tit, val: +v.val || 0, prob: +v.prob, fase: v.fase, resp: v.resp, next: v.next, quando: v.q });
  S.appunt.push({ q: v.q + 'T10:00', titolo: v.next, cli: v.cli, chi: v.resp, tipo: 'Richiamo' });
  CL(v.cli).st.push([now(), `Trattativa aperta: ${v.tit}`, ME().n]); notify(v.resp, `Nuova trattativa: ${CL(v.cli).nome}`, ['trattative']);
  UI.modal = null; toast('Trattativa creata e richiamo in calendario'); go('trattative');
};
A.apriTratt = tId => openModal(EditTrattM, { tId });
function EditTrattM({ tId }) {
  const t = S.trattative.find(x => x.id === tId); if (!t) return null;
  const pv = S.preventivi.filter(p => p.cli === t.cli);
  return <Modal title={'Trattativa · ' + CL(t.cli).nome} onSubmit={e => A.salvaET(tId, vals(e))}
    foot={<><Btn onClick={() => A.nuovoPv(t.cli)}>€ Crea preventivo</Btn><Btn onClick={() => { closeM(); go('clienti', t.cli); }}>Apri cliente</Btn><Btn type="submit" cls="pri" id="btn-salvaet">Salva</Btn></>}>
    <div className="grid g2"><Inp l="Oggetto" name="tit" v={t.titolo} /><Inp l="Valore stimato €" name="val" v={t.val} t="number" /><Sel l="Fase" name="fase" opts={FASI} cur={t.fase} />
      <Sel l="Probabilità" name="prob" opts={['10', '30', '50', '70', '90']} cur={String(t.prob ?? 50)} /><Inp l="Prossima azione" name="next" v={t.next || ''} /><Inp l="Entro il" name="q" v={t.quando || ''} t="date" />
      <Inp l="Motivo (obbligatorio se persa)" name="mot" v={t.motivo || ''} /></div>
    <h2 style={{ marginTop: 14 }}>Preventivi del cliente</h2>
    {pv.length ? pv.map(p => <div className="chk" key={p.id}><b>{p.id}</b><STag s={p.stato} /><Sp />{eur(totals(p).one)}</div>) : <div className="small mut">Nessuno: creane uno da qui.</div>}</Modal>;
}
A.salvaET = (tId, v) => {
  const t = S.trattative.find(x => x.id === tId);
  if (v.fase === 'persa' && !v.mot.trim()) return toast('Per una trattativa persa il motivo è obbligatorio');
  Object.assign(t, { titolo: v.tit, val: +v.val || 0, fase: v.fase, prob: +v.prob, next: v.next, quando: v.q, motivo: v.mot, ferma: false });
  UI.modal = null; toast('Trattativa aggiornata'); render();
};
A.fase = (tId, f) => { const t = S.trattative.find(x => x.id === tId); if (!t) return; t.fase = f; t.ferma = false; toast(`${CL(t.cli).nome}: fase «${FASI.find(x => x[0] === f)[1]}»`); render(); };
A.nuovoApp = c => openModal(AppM, { c });
function AppM({ c }) {
  return <Modal title="Nuovo appuntamento" onSubmit={e => A.salvaApp(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvaapp">Salva</Btn></>}><div className="grid g2">
    <Inp l="Titolo *" name="tit" /><Sel l="Tipo" name="tipo" opts={['Appuntamento', 'Installazione', 'Consegna', 'Richiamo']} />
    <Sel l="Cliente" name="cli" opts={[['', '— nessuno —'], ...opts()]} cur={c || ''} /><Sel l="Chi" name="chi" opts={staff()} cur={UI.me} />
    <Inp l="Giorno" name="g" v="2026-11-21" t="date" /><Inp l="Ora" name="h" v="10:00" t="time" /></div></Modal>;
}
A.salvaApp = v => {
  if (!v.tit.trim()) return toast('Scrivi un titolo');
  S.appunt.push({ q: v.g + 'T' + v.h, titolo: v.tit, cli: v.cli, chi: v.chi, tipo: v.tipo });
  if (v.cli) CL(v.cli).com.push([now(), 'Calendario', `${v.tipo}: ${v.tit} il ${day(v.g)}`, ME().n]);
  if (v.chi !== UI.me) notify(v.chi, `${v.tipo}: ${v.tit} il ${day(v.g)}`, ['calendario']);
  UI.modal = null; toast('Appuntamento in calendario'); go('calendario');
};

/* ---------- preventivi ---------- */
A.nuovoPv = c => openModal(NuovoPvM, { c });
function NuovoPvM({ c }) {
  return <Modal title="Nuovo preventivo" onSubmit={e => { const v = vals(e); A.creaPv(v.cli, v.mod); }} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-creapv">Crea preventivo</Btn></>}>
    <div className="grid g2"><Sel l="Cliente" name="cli" opts={opts()} cur={c} />
      <Sel l="Parti da un modello" name="mod" opts={[['ufficio', 'Postazione ufficio CAD (5 PC, monitor, installazione, stampante, software)'], ['vuoto', 'Preventivo vuoto']]} /></div>
    <div className="small mut" style={{ marginTop: 8 }}>Il listino del cliente e i suoi sconti concordati si applicano da soli.</div></Modal>;
}
A.creaPv = (cli, mod) => {
  const c = CL(cli), id = 'PV-2026-' + pad(++S.seq.PV, 3);
  const righe = mod === 'ufficio' ? [{ code: 'PC-WS-140', qty: 5, sc: 0 }, { code: 'MON-27Q', qty: 10, sc: 0 }, { code: 'SRV-INST', qty: 1, sc: 0 }, { code: 'NOL-MFA3', qty: 1, sc: 0 }, { code: 'GEST-TEAM', qty: 5, sc: 0 }, { code: 'M365-BS', qty: 5, sc: 0 }] : [];
  S.preventivi.unshift({ id, cli, resp: UI.me, listino: c.listino, righe, stato: 'Bozza', ver: 1, st: [[now(), 'Creato da modello ' + (mod === 'ufficio' ? '«Postazione ufficio CAD»' : 'vuoto'), ME().n]] });
  const t = S.trattative.find(x => x.cli === cli && !['vinta', 'persa'].includes(x.fase));
  if (t) { t.fase = 'preventivo'; t.pv = id; } else S.trattative.push({ id: 'T' + (S.trattative.length + 9), cli, titolo: 'Preventivo ' + id, fase: 'preventivo', val: 0, resp: UI.me, pv: id, prob: 50 });
  c.st.push([now(), `Preventivo ${id} in preparazione`, ME().n]); UI.modal = null; toast(`Preventivo ${id} creato con il listino ${c.listino}`); go('preventivi', id);
};
A.addRiga = code => { const p = curPv(), r = p.righe.find(x => x.code === code); r ? r.qty++ : p.righe.push({ code, qty: 1, sc: 0 }); render(); };
A.delRiga = k => { curPv().righe.splice(k, 1); render(); };
A.setRiga = (k, f, v) => { const r = curPv().righe[k]; r[f] = Math.max(0, +v || 0); if (f === 'qty' && r.qty < 1) r.qty = 1; render(); };
A.pvInvia = () => {
  const p = curPv(); if (!p.righe.length) return toast('Aggiungi almeno una riga');
  if (p.stato === 'Rifiutato') { p.ver++; delete p.dec; p.st.push([now(), 'Nuova versione ' + p.ver, ME().n]); }
  const m = motivi(p);
  if (m.length) { p.stato = 'In approvazione'; p.st.push([now(), 'Inviato in approvazione: ' + m.join('; '), ME().n]); notify('nb', `${p.id} da approvare: ${m[0]}`, ['preventivi', p.id]); toast("Va all'amministratore: " + m[0]); }
  else { p.stato = 'Approvato'; p.st.push([now(), 'Confermato: nessuno sconto fuori dai listini concordati', ME().n]); toast('Pronto da inviare'); }
  render();
};
A.appr = () => openModal(ApprM);
function ApprM() {
  const p = curPv();
  return <Modal title={'Decisione su ' + p.id} onSubmit={e => { const v = vals(e); if (decidi(p, v.k, v.c, v.sc)) { UI.modal = null; toast('Decisione registrata e comunicata al commerciale'); render(); } }}
    foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-doappr">Conferma decisione</Btn></>}>
    <div className="alert a-amb">{motivi(p).map((m, i) => <div key={i}>{m}</div>)}</div>
    <div className="grid g2"><Sel l="Decisione" name="k" opts={['Approvato', 'Approvato con modifica', 'Rifiutato']} /><Inp l="Nuovo sconto % sulle righe fuori regola (solo per la modifica)" name="sc" v="6" t="number" /></div>
    <div className="f" style={{ marginTop: 10 }}><label htmlFor="ap-c">Commento (obbligatorio per modifica e rifiuto)</label><textarea className="in" id="ap-c" name="c" defaultValue="Cliente nuovo con 5 postazioni: va bene." /></div></Modal>;
}
export function decidi(p, k, com, sc) {
  if (k !== 'Approvato' && !String(com).trim()) { toast('Il commento è obbligatorio'); return false; }
  if (k === 'Approvato con modifica') { const L = S.scontiListino[p.listino] || {}; p.righe.forEach(r => { if (r.sc > (L[r.code] || 0)) r.sc = Math.max(0, +sc || 0); }); }
  p.stato = k === 'Rifiutato' ? 'Rifiutato' : 'Approvato'; if (k !== 'Rifiutato') p.ver++;
  p.dec = { k, com, chi: ME().n }; p.st.push([now(), `${k} dall'amministratore: ${com}`, ME().n]); log(`${k} ${p.id}: ${com}`);
  notify(p.resp, `${p.id} ${k.toLowerCase()}: ${com}`, ['preventivi', p.id]); return true;
}
A.pvMail = () => {
  const p = curPv(), c = CL(p.cli); p.stato = 'Inviato';
  p.st.push([now(), `Inviato via email a ${c.ref[0]?.[3] || c.email}: PDF del preventivo`, ME().n]);
  c.st.push([now(), `Preventivo ${p.id} inviato`, ME().n]); c.com.push([now(), 'Email', `Preventivo ${p.id} in PDF`, ME().n]);
  const t = S.trattative.find(x => x.cli === p.cli && x.pv === p.id); if (t) { t.fase = 'attesa'; t.val = totals(p).one; }
  toast('Email registrata: il cliente ha ricevuto il PDF. Quando conferma, registra l\'accettazione.'); render();
};
A.portale = () => openModal(() => <Modal title="Anteprima del preventivo" wide><Portale p={curPv()} /></Modal>);
const MODI_ACC = ['Email di conferma del cliente', 'Preventivo firmato (PDF)', 'Conferma al telefono', 'Firma in sede'];
A.regAccetta = () => openModal(AccettaM);
function AccettaM() {
  const p = curPv(), c = CL(p.cli);
  return <Modal title={`Registra l'accettazione di ${p.id}`} onSubmit={e => { const v = vals(e); A.accetta({ p: p.id, via: v.via, nome: String(v.nome || '').trim(), ok: v.ok === 'on' }); }} foot={<><Annulla /><Btn type="submit" cls="ok" id="btn-reg-accetta">✓ Registra accettazione</Btn></>}>
    <div className="small mut" style={{ marginBottom: 10 }}>Il cliente non entra nel gestionale: registra qui come e da chi è arrivata la conferma. Nasce l'ordine del cliente collegato al preventivo.</div>
    <div className="grid g2"><Inp l="Chi ha accettato (nome e cognome)" name="nome" v={c.ref[0]?.[0] || ''} /><Sel l="Come" name="via" opts={MODI_ACC} /></div>
    <label className="chk small" style={{ marginTop: 10 }}><input type="checkbox" name="ok" defaultChecked /> Ho verificato la conferma del cliente (email, firma o telefonata)</label>
  </Modal>;
}
A.stampa = () => openModal(StampaM);
function StampaM() {
  return <Modal title="Stampa del preventivo" onSubmit={e => A.doStampa(vals(e).prn)} foot={<><Annulla /><Btn onClick={() => A.pdfPv(UI.sel)}><Ic k="dl" /> Salva PDF</Btn><Btn type="submit" cls="pri" id="btn-dostampa">Registra stampa</Btn></>}>
    <div className="grid g2"><Sel l="Stampante" name="prn" opts={S.stampanti.filter(s => s.on).map(s => s.n)} /><Inp l="Copie" name="copie" v="1" t="number" min="1" /></div></Modal>;
}
A.doStampa = prn => { const p = curPv(); S.stampe.unshift({ q: now(), doc: p.id, prn, u: ME().n }); p.st.push([now(), 'Stampato su ' + prn, ME().n]); UI.modal = null; toast('Stampa registrata'); render(); };
A.pdfPv = id => printDoc({ kind: 'pv', id });
A.rifiutaCli = pId => openModal(MotivoM, { title: 'Registra il rifiuto del cliente', label: 'Motivo indicato dal cliente (facoltativo)', req: false, btn: 'Rifiuta', cls: 'dang', fn: m => A.doRifCli(pId, m) });
A.doRifCli = (pId, m) => {
  const p = S.preventivi.find(x => x.id === pId), c = CL(p.cli); p.stato = 'Rifiutato'; p.dec = { k: 'Rifiutato dal cliente', com: m || 'nessun motivo', chi: c.nome };
  const t = S.trattative.find(x => x.pv === p.id); if (t) { t.fase = 'persa'; t.motivo = m; }
  notify(p.resp, `${c.nome} ha rifiutato ${p.id}`, ['preventivi', p.id]); UI.modal = null; toast('Risposta registrata'); render();
};
A.accetta = ({ p: pId, via, nome, ok }) => {
  const p = S.preventivi.find(x => x.id === (pId || UI.sel));
  if (!nome || !ok) return toast('Servono il nome e la verifica della conferma');
  p.stato = 'Accettato'; p.acc = { nome, q: now(), via: via || 'Email di conferma del cliente', reg: ME().n };
  const c = CL(p.cli), oid = 'OC-' + (++S.seq.OC);
  const o = { id: oid, pv: p.id, cli: p.cli, stato: 'In approvvigionamento', righe: p.righe.filter(r => !recurring(r.code)).map(r => ({ ...r })), as: { stato: 'In attesa pezzi' } };
  S.ordini.unshift(o); p.ord = oid; p.st.push([now(), `Accettato da ${nome} (${p.acc.via}, versione ${p.ver}) · registrato da ${ME().n} · creato l'ordine ${oid}`, ME().n]);
  const t = S.trattative.find(x => x.cli === p.cli && x.pv === p.id); if (t) { t.fase = 'vinta'; t.val = totals(p).one; }
  c.st.push([now(), `Preventivo ${p.id} accettato · ordine ${oid}`, nome]);
  S.docs.push({ id: 'DOC-' + (++S.seq.DOC), tipo: 'Preventivo accettato', rif: p.id, ord: oid, cli: p.cli, stato: 'Da trasmettere' });
  notify(p.resp, `${c.nome} ha accettato ${p.id}: creato ${oid}`, ['ordini', oid]); notify('sc', `Nuovo ordine del cliente ${oid}: trova i pezzi`, ['ordini', oid]); notify('lm', `Nuovo assemblaggio per ${oid}`, ['assemblaggio']); notify('ac', `Preventivo ${p.id} di ${c.nome} da trasmettere al commercialista`, ['fatturazione']);
  UI.modal = null; if (typeof window !== 'undefined') confetti(); toast(`Accettato! Creato l'ordine del cliente ${oid}`); render();
};

/* ---------- ordini: proposta automatica per coprire i pezzi ---------- */
const TagAz = ({ k }) => k === 'ris' ? <Tag t="Riserva" c="grn" /> : k === 'tr' ? <Tag t="Trasferisci" c="amb" /> : <Tag t="Ordina" c="blu" />;
A.proponi = () => openModal(ProponiM);
function ProponiM() {
  const o = S.ordini.find(x => x.id === UI.sel), pl = piano(o);
  return <Modal title="Proposta per coprire i pezzi" wide foot={<><Annulla /><Btn cls="pri" id="btn-applica" onClick={A.applica}>Applica la proposta</Btn></>}>
    <table><thead><tr><th>Azione</th><th>Articolo</th><th className="n">Q.tà</th><th>Dettaglio</th></tr></thead><tbody>{pl.map((a, i) =>
      <tr key={i}><td><TagAz k={a.k} /></td><td>{IT(a.code).n}</td><td className="n">{a.qty}</td><td className="small">{a.k === 'ris' ? 'Pezzi liberi al Centrale' : a.k === 'tr' ? `Da ${a.da} al Centrale, con DDT` : `${a.forn}, arrivo in ${a.gg} giorni`}</td></tr>)}</tbody></table>
    <div className="small mut" style={{ marginTop: 8 }}>Prima i pezzi liberi della sede di lavoro, poi gli altri negozi, infine il fornitore più rapido.</div></Modal>;
}
A.applica = () => {
  const o = S.ordini.find(x => x.id === UI.sel), pl = piano(o), trBy = {}, poBy = {};
  pl.forEach(a => {
    if (a.k === 'ris') S.riserve.push({ id: 'RS-' + rid(), ord: o.id, code: a.code, sede: 'Centrale', qty: a.qty, tec: 'lm' });
    if (a.k === 'tr') (trBy[a.da] = trBy[a.da] || []).push(a); if (a.k === 'po') (poBy[a.forn] = poBy[a.forn] || []).push(a);
  });
  Object.entries(trBy).forEach(([da, L]) => { L.forEach(a => S.riserve.push({ id: 'RS-' + rid(), ord: o.id, code: a.code, sede: da, qty: a.qty, tec: 'lm', viaggio: true })); creaTrasf(da, 'Centrale', L.map(a => ({ code: a.code, qty: a.qty })), o.id, true); });
  Object.entries(poBy).forEach(([f, L]) => { const fo = S.fornitori.find(x => x.n === f); const id = 'PO-0' + (++S.seq.PO); S.po.push({ id, forn: f, comm: o.id, righe: L.map(a => ({ code: a.code, qty: a.qty, ric: 0 })), stato: 'Ordinato', arrivo: addD(clk(), fo.gg) }); });
  log(`Riserve, trasferimenti e ordini ai fornitori per ${o.id}`); UI.modal = null; toast('Pezzi riservati, trasferimenti con DDT e ordini creati'); render();
};

/* ---------- DDT ---------- */
function nuovoDDT(o) {
  const num = 'DDT-2026-' + pad(++S.seq.DT, 4), c = clk();
  const d = Object.assign({ num, data: c.toISOString(), ora: hhmm(c), aspetto: 'Scatole di cartone', colli: 1, peso: 5 }, o);
  d.righe = d.righe.map(r => ({ ...r, desc: IT(r.code).n })); S.ddt.unshift(d); return num;
}
A.vediDDT = num => {
  const x = S.ddt.find(y => y.num === num); if (!x) return toast('Documento non trovato');
  openModal(() => <Modal title={'Documento di trasporto ' + x.num} wide foot={<><span className="small mut" style={{ marginRight: 'auto' }}>Elementi del D.P.R. 472/1996 · XML secondo la struttura Peppol Despatch Advice (AgID)</span>
    <Btn id="btn-xml" onClick={() => A.xmlDDT(x.num)}><Ic k="dl" /> Scarica XML</Btn><Btn cls="pri" onClick={() => printDoc({ kind: 'ddt', num: x.num })}><Ic k="print" /> Stampa o salva PDF</Btn></>}><DdtDoc d={x} /></Modal>);
};
export function ddtXML(d) {
  const x = xesc;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!-- Struttura semplificata ispirata a Peppol BIS Despatch Advice 3 (profilo italiano AgID). Da validare con il validatore AgID prima dell'uso reale. -->
<DespatchAdvice xmlns="urn:oasis:names:specification:ubl:schema:xsd:DespatchAdvice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:CustomizationID>urn:fdc:peppol.eu:poacc:trns:despatch_advice:3:extended:urn:www.agid.gov.it:trns:ddt:3.1</cbc:CustomizationID>
  <cbc:ProfileID>urn:fdc:peppol.eu:poacc:bis:despatch_advice:3</cbc:ProfileID>
  <cbc:ID>${x(d.num)}</cbc:ID>
  <cbc:IssueDate>${iso(d.data)}</cbc:IssueDate>
  <cbc:IssueTime>${d.ora}:00</cbc:IssueTime>
  <cbc:Note>Causale: ${x(d.causale)}</cbc:Note>
  <cac:DespatchSupplierParty><cac:Party><cac:PartyName><cbc:Name>${x(d.mitt.nome)}</cbc:Name></cac:PartyName><cac:PostalAddress><cbc:StreetName>${x(d.mitt.ind)}</cbc:StreetName><cac:Country><cbc:IdentificationCode>IT</cbc:IdentificationCode></cac:Country></cac:PostalAddress><cac:PartyTaxScheme><cbc:CompanyID>IT${x(d.mitt.piva)}</cbc:CompanyID><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:PartyTaxScheme></cac:Party></cac:DespatchSupplierParty>
  <cac:DeliveryCustomerParty><cac:Party><cac:PartyName><cbc:Name>${x(d.dest.nome)}</cbc:Name></cac:PartyName><cac:PostalAddress><cbc:StreetName>${x(d.dest.ind)}</cbc:StreetName><cac:Country><cbc:IdentificationCode>IT</cbc:IdentificationCode></cac:Country></cac:PostalAddress></cac:Party></cac:DeliveryCustomerParty>
  <cac:Shipment><cbc:ID>${x(d.track || d.num)}</cbc:ID><cbc:GrossWeightMeasure unitCode="KGM">${d.peso}</cbc:GrossWeightMeasure><cbc:TotalTransportHandlingUnitQuantity>${d.colli}</cbc:TotalTransportHandlingUnitQuantity><cac:Consignment><cbc:ID>${x(d.rif)}</cbc:ID><cac:CarrierParty><cac:PartyName><cbc:Name>${x(d.vettore)}</cbc:Name></cac:PartyName></cac:CarrierParty></cac:Consignment><cac:Delivery><cac:DeliveryAddress><cbc:StreetName>${x(d.luogo)}</cbc:StreetName></cac:DeliveryAddress></cac:Delivery></cac:Shipment>
${d.righe.map((r, k) => `  <cac:DespatchLine><cbc:ID>${k + 1}</cbc:ID><cbc:DeliveredQuantity unitCode="H87">${r.qty}</cbc:DeliveredQuantity><cac:OrderLineReference><cbc:LineID>NA</cbc:LineID></cac:OrderLineReference><cac:Item><cbc:Name>${x(r.desc)}</cbc:Name><cac:SellersItemIdentification><cbc:ID>${x(r.code)}</cbc:ID></cac:SellersItemIdentification>${r.ser ? `<cac:ItemInstance><cbc:SerialID>${x(r.ser)}</cbc:SerialID></cac:ItemInstance>` : ''}</cac:Item></cac:DespatchLine>`).join('\n')}
</DespatchAdvice>`;
}
A.xmlDDT = num => { const x = S.ddt.find(y => y.num === num); download(x.num + '.xml', ddtXML(x), 'application/xml'); toast('XML del DDT scaricato'); };

/* ---------- trasferimenti tra sedi ---------- */
export function creaTrasf(da, a, righe, comm, giaRis) {
  const id = 'TR-2026-' + pad(++S.seq.TR, 3), res = [], bloccati = [];
  righe.forEach(r => {
    let sped;
    if (giaRis) { sped = r.qty; S.riserve = S.riserve.filter(x => !(x.viaggio && x.ord === comm && x.code === r.code && x.sede === da)); }
    else sped = Math.min(r.qty, Math.max(0, libero(r.code, da)));
    const bloc = r.qty - sped; if (bloc > 0 && riservato(r.code, da) > 0) bloccati.push({ code: r.code, qty: bloc, sede: da });
    S.stock[r.code][da] -= sped; res.push({ code: r.code, qty: r.qty, sped, bloc: bloc > 0 ? bloc : 0 });
  });
  const track = String(80000000000 + Math.floor(Math.random() * 9e9)).slice(0, 12), tot = res.reduce((x, r) => x + r.sped, 0);
  const ddt = nuovoDDT({ tipo: 'trasferimento', causale: 'Trasferimento tra sedi (non traslativo)', mitt: { nome: NB.nome + ' · ' + da, ind: SEDE_IND[da], piva: NB.piva }, dest: { nome: NB.nome + ' · ' + a, ind: SEDE_IND[a], piva: NB.piva }, luogo: SEDE_IND[a], vettore: 'BRT · corriere convenzionato', track, rif: comm ? ('Ordine del cliente ' + comm + ' · ' + id) : id, righe: res.filter(r => r.sped).map(r => ({ code: r.code, qty: r.sped, ser: serFake(r.code, r.sped) })), colli: Math.max(1, Math.ceil(tot / 4)), peso: Math.max(1, tot * 1.2).toFixed(1) });
  const t = { id, da, a, righe: res, comm, ddt, corr: 'BRT', track, stato: 'Bolla creata', q: now() }; S.trasf.unshift(t);
  bloccati.forEach(b => {
    const rs = S.riserve.find(x => x.code === b.code && x.sede === b.sede);
    const msg = `${ME().n} ha chiesto ${b.qty} × ${IT(b.code).n} da ${b.sede}: il pezzo è riservato per ${rs.ord} e non è partito.`;
    S.avvisi.unshift({ id: 'BL' + rid(), to: rs.tec, t: msg, blocco: true, ris: rs.id, q: now(), letto: false }); log('Blocco momentaneo: ' + msg);
  });
  return { t, bloccati };
}
A.nuovoTr = () => openModal(TrM);
function TrM() {
  const codes = Object.values(S.catalog).filter(i => ['componente', 'finito'].includes(i.t));
  return <Modal title="Nuovo trasferimento tra sedi" onSubmit={e => { const v = vals(e); A.creaTr(v.da, v.a, +v.q, v.c); }} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-creatr">Genera DDT e trasferisci</Btn></>}>
    <div className="grid g3"><Sel l="Da" name="da" opts={SEDI} cur="Sede 2" /><Sel l="A" name="a" opts={SEDI} cur="Sede 3" /><Inp l="Quantità" name="q" v="1" t="number" min="1" /></div>
    <div style={{ marginTop: 10 }}><Sel l="Articolo" name="c" opts={codes.map(i => [i.c, i.n])} cur="SSD-NV-1T" /></div>
    <div className="alert a-blu" style={{ marginTop: 10 }}>I pezzi liberi partono subito, con DDT e corriere. I pezzi riservati ad altri assemblaggi restano bloccati e il tecnico viene avvisato.</div></Modal>;
}
A.creaTr = (da, a, q, c) => {
  if (da === a) return toast('Scegli due sedi diverse');
  const { t, bloccati } = creaTrasf(da, a, [{ code: c, qty: q }], null, false); UI.modal = null;
  toast(bloccati.length ? `Partiti ${t.righe[0].sped} pezzi con ${t.ddt}. ${bloccati[0].qty} bloccati: avvisato il tecnico.` : `${t.ddt} creato, ${t.righe[0].sped} pezzi in partenza`);
  UI.tabM = 'tr'; render();
};
A.avanza = tId => {
  const t = S.trasf.find(x => x.id === tId), nx = { 'Bolla creata': 'Ritirato', 'Ritirato': 'In transito', 'In transito': 'Ricevuto' }; t.stato = nx[t.stato];
  if (t.stato === 'Ricevuto') { t.righe.forEach(r => { S.stock[r.code][t.a] += r.sped; if (t.comm) S.riserve.push({ id: 'RS-' + rid(), ord: t.comm, code: r.code, sede: t.a, qty: r.sped, tec: 'lm' }); }); toast(`Ricevuto in ${t.a}: seriali controllati con ${t.ddt}`); }
  checkReady(); render();
};
A.mantieni = id => { const b = S.avvisi.find(x => x.id === id); b.chiuso = true; log('Riserva mantenuta: ' + b.t); toast('Riserva mantenuta. Decisione salvata nello storico.'); render(); };
A.rilascia = id => { const b = S.avvisi.find(x => x.id === id); b.chiuso = true; S.riserve = S.riserve.filter(r => r.id !== b.ris); log('Pezzo rilasciato: ' + b.t); toast('Pezzo rilasciato: ora è libero'); render(); };

/* ---------- ricezione merce con OCR e smistamento ---------- */
A.ricevi = (pId, ocr = false) => openModal(RiceviM, { pId, ocr });
export const ocrValues = p => ({ n: 'F-' + (3000 + S.seq.PO), d: day(clk()), rows: p.righe.map(r => ({ q: String(r.qty - r.ric), s: serFake(r.code, r.qty - r.ric), x: p.comm !== 'Scorta' ? 'ris' : 'sc' })) });
function RiceviM({ pId, ocr }) {
  const p = S.po.find(x => x.id === pId);
  const [f, setF] = useState(() => ({ n: '', d: '', rows: p.righe.map(() => ({ q: '', s: '', x: p.comm !== 'Scorta' ? 'ris' : 'sc' })) }));
  const [msg, setMsg] = useState(null), [scan, setScan] = useState(false);
  const fill = () => { setScan(true); setTimeout(() => { setF(ocrValues(p)); setScan(false); setMsg('ok'); }, 900); };
  useEffect(() => { if (ocr) fill(); }, []); // eslint-disable-line
  const setRow = (k, key, v) => setF(o => ({ ...o, rows: o.rows.map((r, i) => i === k ? { ...r, [key]: v } : r) }));
  const docN = 'F-' + (3000 + S.seq.PO);
  return <Modal title={'Ricevi e smista · ' + p.id + ' · ' + p.forn} wide onSubmit={e => { e.preventDefault(); if (!f.n.trim()) return setMsg('ko'); A.confRic(pId, f); }}
    foot={<><Btn onClick={() => toast('Difetto segnalato: il pezzo resta fuori dai liberi e si apre una nota per il fornitore')}>Segnala difetto</Btn><Annulla /><Btn type="submit" cls="pri" id="btn-confric">Conferma ricezione e smistamento</Btn></>}>
    <div className="ocr"><div><div className="docimg" id="docimg"><b>{p.forn.toUpperCase()}</b><br />DOCUMENTO DI TRASPORTO<br />N. {docN} del {day(clk())}<br />Dest.: NB Computers S.r.l.<br />
      {p.righe.map(r => <span key={r.code}>{r.code} ...... {r.qty - r.ric} PZ<br /></span>)}S/N: {p.righe.map(r => serFake(r.code, 1)).join(' ')}<br />Colli 1 · kg 3,2{scan && <div className="scan" />}</div>
      <Btn cls="sm" style={{ marginTop: 8, width: '100%', justifyContent: 'center' }} id="btn-ocr" onClick={fill}><Ic k="scan" /> Leggi con OCR</Btn></div>
      <div><div className="grid g2">
        <div className="f"><label htmlFor="rc-n">N. DDT del fornitore *</label><input className="in" id="rc-n" value={f.n} onChange={e => setF({ ...f, n: e.target.value })} /></div>
        <div className="f"><label htmlFor="rc-d">Data DDT</label><input className="in" id="rc-d" value={f.d} onChange={e => setF({ ...f, d: e.target.value })} /></div></div>
        <table style={{ marginTop: 10 }}><thead><tr><th>Articolo</th><th className="n">Attesi</th><th className="n">Arrivati</th><th>Seriali</th><th>Smistamento</th></tr></thead><tbody>
          {p.righe.map((r, k) => <tr key={k}><td>{IT(r.code).n}</td><td className="n">{r.qty - r.ric}</td>
            <td className="n"><input className="in" style={{ width: 64, textAlign: 'right' }} type="number" value={f.rows[k].q} onChange={e => setRow(k, 'q', e.target.value)} /></td>
            <td><input className="in" placeholder="scansiona…" value={f.rows[k].s} onChange={e => setRow(k, 's', e.target.value)} /></td>
            <td><select className="in" value={f.rows[k].x} onChange={e => setRow(k, 'x', e.target.value)}>{p.comm !== 'Scorta' && <option value="ris">Riserva per {p.comm} (Centrale)</option>}<option value="sc">Scorta al Centrale</option>{SEDI.slice(1).map(s => <option key={s} value={'tr:' + s}>Trasferisci a {s}</option>)}</select></td></tr>)}</tbody></table>
        <div className="small mut" style={{ marginTop: 8 }}>{msg === 'ok' ? <><span className="ok-i">✓</span> Dati letti dal documento (affidabilità 97%): controlla e conferma. Quantità e seriali coincidono con l'ordine.</> : msg === 'ko' ? <span className="ko-i">Serve il numero del DDT del fornitore.</span> : 'Premi «Leggi con OCR» per compilare dal documento, oppure inserisci a mano.'}</div>
      </div></div></Modal>;
}
A.confRic = (pId, f) => {
  const p = S.po.find(x => x.id === pId), tr = {}; let tot = 0;
  p.righe.forEach((r, k) => {
    const q = Math.min(r.qty - r.ric, Math.max(0, +f.rows[k].q || 0)), x = f.rows[k].x; if (!q) return;
    r.ric += q; tot += q; S.stock[r.code].Centrale += q;
    if (x === 'ris') S.riserve.push({ id: 'RS-' + rid(), ord: p.comm, code: r.code, sede: 'Centrale', qty: q, tec: 'lm' });
    if (x.startsWith('tr:')) (tr[x.slice(3)] = tr[x.slice(3)] || []).push({ code: r.code, qty: q });
  });
  Object.entries(tr).forEach(([s, L]) => creaTrasf('Centrale', s, L, null, false));
  p.stato = p.righe.every(r => r.ric >= r.qty) ? 'Ricevuto' : 'Ricevuto in parte'; p.ddtF = f.n;
  log(`Ricevuto ${p.id} da ${p.forn} (DDT ${p.ddtF}, ${tot} pezzi) e smistato`); notify('lm', `Arrivati pezzi per ${p.comm}`, ['assemblaggio']);
  UI.modal = null; toast(`Merce ricevuta e smistata: ${tot} pezzi`); checkReady(); render();
};
A.rettifica = v => {
  if (v.q === '') return toast('Inserisci la quantità contata');
  const da = S.stock[v.c][v.s]; S.stock[v.c][v.s] = Math.max(0, +v.q);
  S.inv.unshift({ q: now(), code: v.c, sede: v.s, da, a: +v.q, mot: v.m || '—', u: ME().n }); log(`Rettifica ${v.c} in ${v.s}: ${da} → ${v.q}`); toast('Rettifica registrata'); render();
};

/* ---------- fornitori e telefonate ---------- */
A.regTel = cti => openModal(TelM, { cti });
function TelM({ cti }) {
  return <Modal title={cti ? 'Chiamata dal CRM · centralino VoIP' : 'Registra telefonata'} onSubmit={e => A.salvaTel(vals(e), cti)} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvatel">Salva nel registro</Btn></>}>
    <div className="grid g2"><Sel l="Fornitore" name="f" opts={S.fornitori.map(f => f.n)} /><Sel l="Ha telefonato *" name="chi" opts={USERS.map(u => [u.id, u.n])} cur={UI.me} disabled={cti} />
      <Sel l="Per l'ordine del cliente" name="c" opts={S.ordini.map(o => o.id)} /><Box l="Registrato da">{ME().n} (automatico)</Box></div>
    <div style={{ marginTop: 10 }}><Inp l="Esito" name="e" v={cti ? 'Confermati 5 RTX 4060, arrivo in 3 giorni' : ''} /></div>
    <div className="alert a-vio" style={{ marginTop: 10 }}><b>Assistente AI (livello 3):</b>&nbsp;{sugg()}</div>
    {cti && <div className="small mut">Origine: centralino VoIP · chi chiama è riconosciuto dal suo interno; la trascrizione resta allegata.</div>}</Modal>;
}
A.salvaTel = (v, cti) => { S.calls.push({ id: 'TEL-0' + (++S.seq.TEL), q: now(), forn: v.f, chi: cti ? UI.me : v.chi, reg: UI.me, comm: v.c, esito: v.e || '—', orig: cti ? 'Centralino VoIP' : 'Manuale' }); UI.modal = null; toast('Telefonata registrata: si sa chi ha chiamato'); render(); };
A.nuovoForn = () => openModal(() => <Modal title="Nuovo fornitore" wide onSubmit={e => A.salvaForn(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvaforn">Salva</Btn></>}><div className="grid g3">
  <Inp l="Ragione sociale *" name="n" /><Inp l="Giorni di consegna" name="g" v="4" t="number" /><Inp l="Prezzo rispetto alla media %" name="k" v="0" t="number" /><Inp l="Telefono" name="t" /><Inp l="Email ordini" name="e" /></div></Modal>);
A.salvaForn = v => { if (!v.n.trim()) return toast('Serve il nome'); S.fornitori.push({ n: v.n, gg: +v.g || 4, k: 1 + (+v.k || 0) / 100, tel: v.t, email: v.e }); log('Nuovo fornitore ' + v.n); UI.modal = null; toast('Fornitore aggiunto'); render(); };
A.nuovoPO = () => openModal(() => <Modal title="Ordine al fornitore" onSubmit={e => A.salvaPO(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvapo">Invia ordine</Btn></>}><div className="grid g2">
  <Sel l="Fornitore" name="f" opts={S.fornitori.map(f => f.n)} /><Sel l="Articolo" name="c" opts={Object.values(S.catalog).filter(i => ['componente', 'finito'].includes(i.t)).map(i => [i.c, i.n])} />
  <Inp l="Quantità" name="q" v="5" t="number" /><Sel l="Per" name="per" opts={['Scorta magazzino', ...S.ordini.filter(o => o.id !== 'OC-399').map(o => o.id)]} /></div></Modal>);
A.salvaPO = v => { const f = S.fornitori.find(x => x.n === v.f), id = 'PO-0' + (++S.seq.PO); S.po.push({ id, forn: f.n, comm: v.per === 'Scorta magazzino' ? 'Scorta' : v.per, righe: [{ code: v.c, qty: +v.q || 1, ric: 0 }], stato: 'Ordinato', arrivo: addD(clk(), f.gg) }); log(`Ordine ${id} a ${f.n}`); UI.modal = null; toast(`Ordine ${id} inviato a ${f.n}`); render(); };

/* ---------- assemblaggio ---------- */
export function checkReady() { S.ordini.forEach(o => { if (o.as && o.as.stato === 'In attesa pezzi' && o.id !== 'OC-399' && pronto(o) && !o.avvisato) { o.avvisato = true; notify('lm', `${o.id}: tutti i pezzi sono pronti, puoi avviare l'assemblaggio`, ['assemblaggio']); } }); }
A.avvia = oId => { const o = S.ordini.find(x => x.id === oId); o.as.stato = 'In lavorazione'; o.stato = 'In assemblaggio'; log(`Avviato assemblaggio ${o.id}`); toast('Assemblaggio avviato'); render(); };
A.seriali = oId => {
  const o = S.ordini.find(x => x.id === oId), n = o.righe.filter(r => IT(r.code).bom).reduce((a, r) => a + r.qty, 0);
  o.as.seriali = Array.from({ length: n }, () => 'NB-PC-' + (++S.seq.SN) + '-26');
  fabbisogno(o).forEach(x => { S.stock[x.code].Centrale -= x.q; S.riserve = S.riserve.filter(r => !(r.ord === o.id && r.code === x.code && r.sede === 'Centrale')); });
  o.as.stato = 'Completato'; o.stato = 'Pronto'; notify('sc', `${o.id} pronto per la spedizione`, ['ordini', o.id]); notify('gr', `${o.id} pronto: prepara colli ed etichetta`, ['ordini', o.id]);
  log(`Chiuso assemblaggio ${o.id}: seriali ${o.as.seriali.join(', ')}`); toast(`${n} PC finiti, seriali registrati`); render();
};

/* ---------- spedizioni e tracking ---------- */
const avvisaCliente = (s, testo) => { if (!S.proattivo) return; const c = CL(s.cli), ch = consenso(c, 'Messaggi WhatsApp') && S.moduli.wa ? 'WhatsApp' : 'Email'; c.com.push([now(), ch, testo, 'Notification Manager']); return ch; };
A.spedisci = () => openModal(SpedM);
function SpedM() {
  const o = S.ordini.find(x => x.id === UI.sel);
  return <Modal title={'Spedisci ' + o.id} onSubmit={e => A.doSped(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-dosped">Genera etichetta e DDT</Btn></>}>
    <div className="grid g3"><Sel l="Corriere" name="corr" opts={CORRIERI.filter(c => S.corrieri[c].on)} cur="DHL" /><Inp l="Colli" name="k" v="3" t="number" /><Inp l="Peso (kg)" name="p" v="68" t="number" /></div>
    <div className="small mut" style={{ marginTop: 8 }}>Il CRM genera etichetta e DDT, registra il numero di tracking e, con il tracking proattivo, avvisa il cliente a ogni cambio di stato.</div></Modal>;
}
A.doSped = v => {
  const o = S.ordini.find(x => x.id === UI.sel), c = CL(o.cli), corr = v.corr || 'DHL', id = 'SP-2026-' + pad(++S.seq.SP, 3);
  const track = (corr === 'DHL' ? 'JD01' : corr.slice(0, 2)) + String(Math.floor(1e9 + Math.random() * 8e9));
  const righe = o.righe.map(r => ({ code: r.code, qty: r.qty, ser: IT(r.code).bom ? (o.as?.seriali || []).join(', ') : '' }));
  const ddt = nuovoDDT({ tipo: 'vendita', causale: 'Vendita', mitt: NB, dest: { nome: c.nome, ind: c.ind || '—', piva: c.piva }, luogo: c.ind || '—', vettore: corr, track, rif: `Ordine ${o.id} · preventivo ${o.pv}`, righe, colli: +v.k || 1, peso: +v.p || 1 });
  const q0 = now(), ev = [[q0, 'Ordine ricevuto', 'Manuale'], [q0, 'Pagamento confermato', 'Manuale'], [q0, 'In preparazione', 'Manuale'], [now(), 'Etichetta generata', 'Manuale'], [now(), 'Affidato al corriere', S.corrieri[corr].modo]];
  const s = { id, cli: o.cli, ord: o.id, corr, track, dSped: clk().toISOString(), dPrev: addD(clk(), 2), stato: 'Affidato al corriere', upd: clk().toISOString(), orig: S.corrieri[corr].modo, note: '', ev, ddt };
  S.sped.unshift(s); o.stato = 'Spedito'; o.sped = id; c.st.push([now(), `Ordine ${o.id} affidato a ${corr} · ${track}`, ME().n]);
  const ch = avvisaCliente(s, `La sua spedizione ${o.id} è stata affidata a ${corr}. Tracking: ${trackLink(s)}`);
  UI.modal = null; toast(`Etichetta e ${ddt} pronti${ch ? ` · cliente avvisato via ${ch}` : ''}`); go('spedizioni', id);
};
function applicaStato(s, st, orig, nota) {
  s.stato = st; s.upd = now(); s.orig = orig; s.ev.push([s.upd, st, orig, nota || '']);
  if (st === 'Consegnato') { const o = S.ordini.find(x => x.id === s.ord); if (o) { o.stato = 'Consegnato'; const p = S.preventivi.find(x => x.id === o.pv); p && notify(p.resp, `${o.id} consegnato a ${CL(o.cli).nome}`, ['ordini', o.id]); } }
  return avvisaCliente(s, `Aggiornamento spedizione ${s.ord}: ${st}${st === 'In consegna' ? ' (arriva oggi)' : ''}`);
}
const origWh = s => S.corrieri[s.corr]?.modo === 'Multicarrier' ? 'Multicarrier' : 'Webhook';
A.webhook = sId => {
  const s = S.sped.find(x => x.id === sId); if (s.stato === 'Consegnato') return toast('Spedizione già consegnata');
  const st = prossimo(s), orig = origWh(s);
  if (s.manual) { s.pend = { stato: st, orig, q: now() }; toast('Il corriere ha inviato un aggiornamento: correzione manuale protetta, serve conferma'); return render(); }
  const ch = applicaStato(s, st, orig); toast(`${s.corr} → «${st}»${ch ? ` · cliente avvisato via ${ch}` : ''}`); render();
};
A.webhookAll = () => { let n = 0; S.sped.filter(s => s.stato !== 'Consegnato').forEach(s => { const st = prossimo(s), orig = origWh(s); if (s.manual) s.pend = { stato: st, orig, q: now() }; else { applicaStato(s, st, orig); n++; } }); toast(`${n} spedizioni aggiornate dai corrieri`); render(); };
A.pendOk = sId => { const s = S.sped.find(x => x.id === sId); applicaStato(s, s.pend.stato, s.pend.orig, 'accettato da ' + ME().n); s.manual = false; delete s.pend; render(); };
A.pendNo = sId => { const s = S.sped.find(x => x.id === sId); s.ev.push([now(), s.stato, 'Manuale', "aggiornamento del corriere ignorato da " + ME().n]); delete s.pend; log(`${s.id}: mantenuta la correzione manuale`); render(); };
A.setSped = (f, v) => {
  const s = S.sped.find(x => x.id === UI.sel), old = s[f]; if (old === v) return; s[f] = v;
  if (f === 'stato') { s.manual = true; delete s.pend; s.upd = now(); s.orig = 'Manuale'; s.ev.push([s.upd, v, 'Manuale', 'correzione di ' + ME().n]); if (v === 'Consegnato') applicaStato(s, 'Consegnato', 'Manuale'); else avvisaCliente(s, `Aggiornamento spedizione ${s.ord}: ${v}`); }
  else { s.upd = now(); if (f !== 'note') { s.manual = true; s.orig = 'Manuale'; } }
  log(`${s.id}: ${f} da «${old}» a «${v}» (correzione manuale)`); render();
};
A.inviaLink = sId => { const s = S.sped.find(x => x.id === sId), c = CL(s.cli), ch = consenso(c, 'Messaggi WhatsApp') ? 'WhatsApp' : 'Email'; c.com.push([now(), ch, 'Link di tracciamento: ' + trackLink(s), ME().n]); toast(`Link inviato via ${ch} a ${c.nome}`); render(); };
A.linkTrack = sId => openModal(TrackM, { sId });
function TrackM({ sId }) {
  const s = S.sped.find(x => x.id === sId);
  return <Modal title={'Pagina di tracciamento ' + s.track} wide><div className="portal"><div className="pbar"><Ic k="lock" style={{ width: 13, height: 13 }} /> {trackLink(s).replace('https://', '')}</div>
    <div style={{ padding: 16 }}><div className="row"><b style={{ fontSize: 18 }}>{s.corr}</b><span className="mut">{s.track}</span><Sp /><STag s={s.stato} /></div>
      <div className="small mut">Ordine {s.ord} · consegna prevista {day(s.dPrev)}</div><Stepper s={s} />
      <div className="tl small">{[...s.ev].reverse().map((e, i) => <div key={i}>{e[1]}<small>{fmt(e[0])}</small></div>)}</div></div></div>
    <div className="small mut" style={{ marginTop: 8 }}>Pagina di tracciamento con il marchio NB Computers, alimentata dal corriere o dalla piattaforma {S.multi}.</div></Modal>;
}
A.nuovaSped = () => openModal(() => <Modal title="Spedizione registrata a mano" onSubmit={e => A.salvaSped(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri">Salva</Btn></>}><div className="grid g3">
  <Sel l="Cliente" name="c" opts={opts()} /><Inp l="Numero ordine" name="o" v="OC-395" /><Sel l="Corriere" name="k" opts={CORRIERI} /><Inp l="Numero tracking" name="t" />
  <Inp l="Data spedizione" name="d" v={iso(clk())} t="date" /><Inp l="Consegna prevista" name="p" v={iso(addD(clk(), 2))} t="date" /></div></Modal>);
A.salvaSped = v => {
  if (!v.t.trim()) return toast('Serve il numero di tracking');
  const id = 'SP-2026-' + pad(++S.seq.SP, 3);
  S.sped.unshift({ id, cli: v.c, ord: v.o, corr: v.k, track: v.t, dSped: v.d, dPrev: v.p, stato: 'Affidato al corriere', upd: now(), orig: 'Manuale', note: '', manual: true, ev: [[clk().toISOString(), 'Affidato al corriere', 'Manuale', ME().n]] });
  UI.modal = null; toast('Spedizione registrata'); go('spedizioni', id);
};

/* ---------- centralino AI ---------- */
const aiL = t => { UI.aiLog = UI.aiLog || []; UI.aiLog.push(t); };
function bot(t) {
  const st = UI.chatSt, tx = t.toLowerCase(), ch = UI.chCanale || 'Telefono', say = m => UI.chat.push(['ai', m]);
  if (/operator|persona|umano|collega/.test(tx)) { say('La passo subito a un collega. Gli lascio il riepilogo della conversazione, così non deve ripetere nulla.'); UI.chat.push(['sys', 'Human Handover → R. Gialli (Accoglienza)']); aiL('Human Handover: conversazione passata a un operatore'); st.step = 0; return; }
  if (st.step === 0) { if (/dove|ordin|spedi|traccia|tracking|arriva|pacco/.test(tx)) { say("Mi può comunicare il numero dell'ordine?"); aiL(`Canale: ${ch} · intento riconosciuto: stato dell'ordine`); } else say("Posso aiutarla con ordini, spedizioni, preventivi e appuntamenti. Mi dice il numero dell'ordine?"); st.step = 1; return; }
  if (st.step === 1) {
    const m = tx.match(/(\d{3,6})/), s = m && S.sped.find(x => x.ord.replace(/\D/g, '').endsWith(m[1]) || x.ord.replace(/\D/g, '') === m[1]);
    if (!s) { say(`Non trovo un ordine con il numero ${m ? m[1] : 'indicato'}. Me lo può ripetere? Lo trova nell'email di conferma.`); aiL('Order Manager: nessun ordine trovato'); return; }
    st.sp = s.id; st.step = 2; say("Grazie. Per proteggere i suoi dati, mi conferma l'email o le ultime tre cifre del telefono registrato?"); aiL(`Order Manager: trovato ${s.ord} (${CL(s.cli).nome})`); return;
  }
  if (st.step === 2) {
    const s = S.sped.find(x => x.id === st.sp), c = CL(s.cli), digits = c.tel.replace(/\D/g, '');
    const ok = tx.includes(c.email.toLowerCase()) || (tx.replace(/\D/g, '').length === 3 && digits.endsWith(tx.replace(/\D/g, '')));
    if (!ok) { say("I dati non corrispondono a quelli registrati: per tutelare la privacy non posso dare informazioni sull'ordine. Vuole parlare con un operatore?"); aiL('Verifica identità: non superata · nessun dato comunicato'); st.step = 0; return; }
    aiL('Verifica identità: superata ✓'); aiL(`Tracking Manager: ${s.corr} · ${s.stato} · fonte ${s.orig}`);
    const fr = frase(s);
    say(`Dopo aver verificato la sua identità, le confermo che il suo ordine è stato spedito tramite ${s.corr}. ${fr.charAt(0).toUpperCase() + fr.slice(1)}${s.stato === 'Consegnato' ? '.' : ` e la consegna è prevista per ${quando(s.dPrev)}.`} Desidera ricevere il link di tracciamento tramite WhatsApp?`); st.step = 3; return;
  }
  if (st.step === 3) {
    const s = S.sped.find(x => x.id === st.sp), c = CL(s.cli);
    if (/^(s[iì]|certo|ok|va bene|volentieri)/.test(tx.trim())) {
      if (!consenso(c, 'Messaggi WhatsApp')) { say('Non risulta il consenso ai messaggi WhatsApp: le invio il link per email.'); c.com.push([now(), 'Email', 'Link di tracciamento: ' + trackLink(s), 'Centralino AI']); aiL('Notification Manager: link inviato via email (manca il consenso WhatsApp)'); }
      else { say('Certamente, le invio il link.'); UI.chat.push(['sys', `WhatsApp inviato a ${c.tel} · ${trackLink(s).replace('https://', '')}`]); c.com.push([now(), 'WhatsApp', 'Link di tracciamento: ' + trackLink(s), 'Centralino AI']); aiL('Notification Manager: link inviato su WhatsApp'); }
    } else say('Va bene. Posso aiutarla in altro?');
    st.step = 0;
  }
}
A.chatSend = t => { t = String(t || '').trim(); if (!t) return; UI.chat = [...UI.chat, ['cl', t]]; bot(t); render(); };
A.chatReset = () => { UI.chat = []; UI.chatSt = { step: 0 }; UI.aiLog = []; commit({ save: false }); };
A.chatDemo = () => {
  A.chatReset();
  ['Dove si trova il mio ordine?', 'OC-398', 'giulia.campione@esempio.it', 'Sì'].forEach((t, k) => setTimeout(() => {
    UI.chat = [...UI.chat, ['cl', t]]; commit({ save: false }); setTimeout(() => { bot(t); render(); }, 500);
  }, k * 1500));
};
export function ChatBox({ full = true }) {
  const [txt, setTxt] = useState(''), ref = useRef();
  useEffect(() => { if (ref.current) ref.current.scrollTop = ref.current.scrollHeight; });
  const send = t => { A.chatSend(t); setTxt(''); };
  const chips = ['Dove si trova il mio ordine?', 'OC-398', 'giulia.campione@esempio.it', 'Sì', ...(full ? ['Vorrei parlare con un operatore'] : [])];
  return <>
    <div className="chat" id="chat" ref={ref}>{UI.chat.length ? UI.chat.map((m, i) => <div key={i} className={'bub ' + m[0]}>{m[1]}</div>) : <div className="bub sys">Scrivi come se fossi il cliente, per esempio «Dove si trova il mio ordine?»</div>}</div>
    <div className="row" style={{ marginTop: 10 }}><input className="in" id="chat-in" placeholder={full ? 'Messaggio del cliente…' : 'Messaggio…'} style={{ flex: 1 }} value={txt} onChange={e => setTxt(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); send(txt); } }} />
      <Btn cls="pri" id="btn-chatsend" onClick={() => send(txt)}>Invia</Btn></div>
    <div className="chips" style={{ marginTop: 8 }}>{chips.map(x => <button type="button" key={x} className="chip" onClick={() => send(x)}>{x}</button>)}</div>
  </>;
}
A.dettatura = () => openModal(DettaturaM);
const DETT = "«Buongiorno, sono Luca Esempio di Arredi Demo. Vi chiamo per tre portatili per i nostri agenti. Il mio numero è 000 000 0008 e l'email luca.esempio@esempio.it»";
function DettaturaM() {
  const [k, setK] = useState(0);
  useEffect(() => { const iv = setInterval(() => setK(x => { if (x >= DETT.length) { clearInterval(iv); return x; } return x + 4; }), 40); return () => clearInterval(iv); }, []);
  const fine = k >= DETT.length;
  return <Modal title="AI vocale · dati dettati durante la telefonata" wide foot={<><Annulla /><Btn cls="pri" id="btn-voce" disabled={!fine} onClick={A.creaDaVoce}>Crea scheda e richiesta</Btn></>}>
    <div className="grid g2"><div><div className="lab">Trascrizione</div><div className="docimg" style={{ font: '13px/1.6 Inter,sans-serif', minHeight: 150 }}>{DETT.slice(0, k)}</div></div>
      <div><div className="lab">Dati riconosciuti</div><div className="small" style={{ marginTop: 6 }}>{fine ? [['Nome', 'Luca Esempio'], ['Azienda', 'Arredi Demo'], ['Telefono', '000 000 0008'], ['Email', 'luca.esempio@esempio.it'], ['Richiesta', '3 portatili per gli agenti']].map(x =>
        <div className="chk" key={x[0]}><span className="ok-i">✓</span><span className="mut" style={{ width: 70 }}>{x[0]}</span><b>{x[1]}</b></div>) : <span className="mut">In ascolto…</span>}</div></div></div></Modal>;
}
A.creaDaVoce = () => {
  const id = 'C' + (S.clienti.length + 1), r = nextId('R', 'R-2026-');
  S.clienti.push({ id, cod: 'CL-' + pad(++S.seq.CL, 5), tipo: 'Azienda', nome: 'Arredi Demo', piva: '', cf: '', tel: '000 000 0008', email: 'luca.esempio@esempio.it', sdi: '', pec: '', listino: 'Aziende B', resp: 'mb', canale: 'Telefono (AI vocale)', ind: '', ref: [['Luca Esempio', 'Titolare', '000 000 0008', 'luca.esempio@esempio.it']], cons: [], com: [], st: [[now(), "Scheda creata dall'AI vocale e confermata da " + ME().n, ME().n]] });
  S.richieste.unshift({ id: r, cli: id, titolo: '3 portatili per gli agenti', canale: 'Telefono', stato: 'Assegnata', resp: 'mb', descr: 'Dati dettati durante la telefonata.' });
  UI.modal = null; toast('Scheda e richiesta create dalla telefonata'); go('clienti', id);
};

/* ---------- integrazioni e automazioni ---------- */
A.ocrDemo = () => { UI.tabM = 'arr'; const p = S.po.find(x => x.stato !== 'Ricevuto'); if (p) { go('magazzini'); A.ricevi(p.id); } else toast('Nessun arrivo da leggere: crea prima un ordine al fornitore'); };
A.erpSync = () => { S.syncLog = S.syncLog || []; S.syncLog.unshift(`${fmt(now())} · ERP/CRM: ${S.clienti.length} anagrafiche e ${Object.keys(S.catalog).length} articoli allineati, 0 conflitti`); toast('Sincronizzazione completata'); render(); };
A.ediSend = () => { S.syncLog = S.syncLog || []; S.syncLog.unshift(`${fmt(now())} · SFTP/EDI: inviato listino_2026.csv a Alfa Distribuzione · ricevuta OK`); toast('File inviato via SFTP'); render(); };
A.prioSu = k => { const L = S.priorita; if (k < 2) return toast('La correzione manuale resta sempre al primo posto'); [L[k - 1], L[k]] = [L[k], L[k - 1]]; render(); };
A.setMod = (path, on) => {
  const p = path.split('.');
  if (p[0] === 'corr') S.corrieri[p[1]].on = on; else if (p[0] === 'proattivo') S.proattivo = on; else if (p[0] === 'campo') S.campi[p[1]] = on; else S.moduli[p[0]] = on;
  log(`Integrazione ${p.join(' ')}: ${on ? 'attivata' : 'disattivata'}`); render();
};
A.setCorrModo = (c, v) => { S.corrieri[c].modo = v; log(`${c}: tracking ${v}`); render(); };

/* ---------- trasmissione al commercialista (il gestionale non emette fatture) ---------- */
export const COMM_DEF = { nome: 'Studio commercialista (DEMO)', email: 'commercialista.demo@esempio.it', pec: 'commercialista.demo@pec.esempio.it', canale: 'email' };
export const comm = () => (S.commercialista = S.commercialista || { ...COMM_DEF });
A.setComm = (k, v) => { comm()[k] = v; render(); };
const datiPv = d => {
  const p = S.preventivi.find(q => q.id === d.rif), c = CL(d.cli), t = totals(p);
  const righe = p.righe.map(r => { const pu = price(r.code, p.listino), imp = pu * r.qty * (1 - r.sc / 100), ric = recurring(r.code), iva = imp * 0.22;
    return { codice: r.code, descr: IT(r.code).n, tipo: IT(r.code).t, qty: r.qty, prezzo: pu, sconto: r.sc, imponibile: imp, ivaPct: 22, iva, totale: imp + iva, ricorrente: ric }; });
  return { id: p.id, data: p.acc?.q ? Date.parse(p.acc.q) || p.acc.q : null, accettatoDa: p.acc?.nome || '', ordine: d.ord || p.ord || '',
    cliente: { cod: c.cod, nome: c.nome, tipo: c.tipo, piva: c.piva, cf: c.cf, sdi: c.sdi, pec: c.pec, ind: c.ind, email: c.email }, righe,
    totali: { imponibile: t.one, iva: t.iva, totale: t.tot, mensile: t.mon } };
};
const b64Blob = (b, type) => new Blob([Uint8Array.from(atob(b), ch => ch.charCodeAt(0))], { type });
A.scaricaAllegato = a => { const u = URL.createObjectURL(b64Blob(a.base64, a.tipo)), x = document.createElement('a'); x.href = u; x.download = a.nome; document.body.append(x); x.click(); setTimeout(() => { URL.revokeObjectURL(u); x.remove(); }, 500); };
A.trasmetti = async ids => {
  const cm = comm(), dest = cm.canale === 'pec' ? cm.pec : cm.email;
  const docs = ids.map(i => S.docs.find(d => d.id === i)).filter(d => d && S.preventivi.find(q => q.id === d.rif));
  if (!docs.length) return toast('Nessun preventivo pronto da trasmettere');
  let j;
  try {
    const r = await fetch('/api/commercialista', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ canale: cm.canale, dest, azienda: NB, pvs: docs.map(datiPv) }) });
    j = await r.json(); if (!r.ok) return toast(j.error || 'Trasmissione non riuscita');
  } catch (e) { return toast('Server non raggiungibile: riprova tra poco'); }
  docs.forEach(d => { d.stato = 'Trasmesso'; d.esito = `${fmt(now())} · ${j.esito}`; });
  log(`Trasmessi al commercialista: ${docs.map(d => d.rif).join(', ')} (${j.canale})`); render();
  UI.ultimaTrasm = j; toast(j.simulato ? 'Trasmissione simulata: file pronti da scaricare' : 'Trasmesso al commercialista');
  if (UI.tourI < 0) openModal(TrasmM, { j });
};
function TrasmM({ j }) {
  return <Modal title="Trasmissione al commercialista" foot={<Btn cls="pri" onClick={closeM}>Chiudi</Btn>}>
    <div className={'alert ' + (j.simulato ? 'a-amb' : 'a-grn')}>{j.esito}</div>
    <div className="small mut" style={{ marginBottom: 6 }}>Allegati trasmessi: puoi scaricarne una copia.</div>
    {j.allegati.map(a => <div className="chk" key={a.nome}><Ic k="dl" /><span>{a.nome}</span><Sp /><Btn cls="sm" onClick={() => A.scaricaAllegato(a)}>Scarica</Btn></div>)}
  </Modal>;
}
A.ricevuta = dId => { const x = S.docs.find(y => y.id === dId); x.stato = 'Registrato'; x.esito = (x.esito ? x.esito + ' · ' : '') + `registrato dal commercialista il ${fmt(now())}`; log(`Commercialista: registrato ${x.rif}`); toast('Segnato come registrato dal commercialista'); render(); };
A.daCorreggere = dId => { const x = S.docs.find(y => y.id === dId); x.stato = 'Da trasmettere'; x.esito = (x.esito ? x.esito + ' · ' : '') + 'da ritrasmettere'; render(); };

/* ---------- impostazioni ---------- */
A.scegliInst = k => { S.install = { scelta: k, stato: 'Da avviare', passi: 0 }; render(); };
A.installa = () => {
  S.install.stato = 'In corso'; S.install.passi = 0; render();
  const iv = setInterval(() => { S.install.passi++; if (S.install.passi >= 5) { S.install.stato = 'Completata'; clearInterval(iv); log('Installazione completata: ' + (S.install.scelta === 'cloud' ? 'cloud' : 'server aziendale')); toast('Installazione completata'); } render(); }, 700);
};
A.addCampo = n => { n = n.trim(); if (!n) return; S.campiExtra = [...(S.campiExtra || []), n]; log('Nuovo campo obbligatorio: ' + n); toast('Campo aggiunto: sarà richiesto nei nuovi clienti'); render(); };
A.sblocca = async email => { await fetch('/api/accessi', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }) }); log('Account sbloccato: ' + email); toast('Account sbloccato'); render(); };
A.addPrn = tipo => openModal(() => <Modal title={'Collega stampante · ' + tipo} onSubmit={e => A.salvaPrn(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvaprn">Collega e salva</Btn></>}><div className="grid g2">
  <Inp l="Nome" name="n" v={'Stampante ' + tipo} /><Inp l={tipo === 'Rete (IP)' ? 'Indirizzo IP' : 'Connessione'} name="conn" v={tipo === 'Rete (IP)' ? '192.168.1.' : tipo} />
  <Sel l="Sede" name="sede" opts={SEDI} /><Sel l="Proprietà" name="prop" opts={['Di proprietà', 'Leasing', 'Noleggio']} /><Inp l="Società che la gestisce" name="gest" /><Inp l="N. contratto" name="contr" />
  <Inp l="Scadenza contratto" name="scad" t="date" /><Inp l="Canone mensile €" name="can" v="0" t="number" /></div></Modal>);
A.salvaPrn = v => { S.stampanti.push({ n: v.n, conn: v.conn, sede: v.sede, prop: v.prop, gest: v.gest, contr: v.contr, scad: v.scad, canone: +v.can || 0, on: true }); log('Collegata stampante ' + v.n); UI.modal = null; toast('Stampante collegata'); render(); };
A.nuovoDisp = () => openModal(() => <Modal title="Dispositivo presso un cliente" onSubmit={e => A.salvaDisp(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri">Salva</Btn></>}><div className="grid g2">
  <Sel l="Cliente" name="cli" opts={S.clienti.map(c => c.nome)} /><Inp l="Dispositivo" name="disp" v="2 stampanti A4 a noleggio" /><Inp l="Gestito da" name="gest" v="Beta Office Service" />
  <Inp l="Scadenza" name="scad" t="date" /><Inp l="Canone mensile €" name="can" v="60" t="number" /></div></Modal>);
A.salvaDisp = v => { S.dispClienti.push({ cli: v.cli, disp: v.disp, gest: v.gest, scad: v.scad, canone: +v.can || 0 }); UI.modal = null; toast('Dispositivo registrato'); render(); };
A.nuovoArt = () => openModal(() => <Modal title="Nuovo articolo" wide onSubmit={e => A.salvaArt(vals(e))} foot={<><Annulla /><Btn type="submit" cls="pri" id="btn-salvaart">Salva articolo</Btn></>}><div className="grid g3">
  <Inp l="Codice *" name="c" /><Inp l="Descrizione *" name="n" /><Sel l="Tipo" name="t" opts={[['componente', 'Componente'], ['finito', 'Prodotto finito'], ['servizio', 'Servizio'], ['canone', 'Canone'], ['noleggio', 'Noleggio']]} />
  <Inp l="Costo €" name="k" v="0" t="number" /><Inp l="Prezzo Privati €" name="p0" v="0" t="number" /><Inp l="Prezzo Aziende A €" name="p1" v="0" t="number" /><Inp l="Prezzo Aziende B €" name="p2" v="0" t="number" />
  <Inp l="Durata (mesi, per canoni/noleggi)" name="d" t="number" /></div></Modal>);
A.salvaArt = v => {
  const c = v.c.trim().toUpperCase(); if (!c || !v.n.trim()) return toast('Servono codice e descrizione'); if (S.catalog[c]) return toast('Codice già esistente');
  S.catalog[c] = { c, n: v.n, t: v.t, costo: +v.k || 0, p: [+v.p0 || 0, +v.p1 || 0, +v.p2 || 0], ...(+v.d ? { durata: +v.d } : {}) };
  S.stock[c] = {}; SEDI.forEach(s => (S.stock[c][s] = 0)); log('Nuovo articolo ' + c); UI.modal = null; toast('Articolo aggiunto al catalogo'); go('catalogo', c);
};
A.setSconto = (l, c, v) => { S.scontiListino[l][c] = Math.max(0, +v || 0); log(`Listino di scontistica ${l} · ${c}: ${v}%`); render(); };
A.setSic = (k, v) => {
  S.sicurezza[k] = Math.max(1, +v || 1); log('Sicurezza: ' + k + ' = ' + v); render();
  /* il server applica le regole solo se arrivano dall'amministratore (e le riporta nei limiti consentiti) */
  fetch('/api/accessi', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ sicurezza: S.sicurezza }) })
    .then(r => r.ok ? r.json() : null).then(j => { if (j?.sicurezza) { S.sicurezza = { ...S.sicurezza, ...j.sicurezza }; render(); } }).catch(() => {});
};
A.setMargine = v => { S.regole.margine = +v; log('Margine minimo = ' + v); render(); };

/* ---------- ⌘K: cerca o fai ---------- */
A.pal = () => openModal(PalM);
function palItems(q) {
  q = q.toLowerCase(); const out = [];
  S.clienti.forEach(c => (c.nome + c.tel + c.piva + c.cod).toLowerCase().includes(q) && out.push(['Cliente', c.nome, ['clienti', c.id]]));
  S.preventivi.forEach(p => (p.id + CL(p.cli).nome).toLowerCase().includes(q) && out.push(['Preventivo', p.id + ' · ' + p.stato, ['preventivi', p.id]]));
  S.ordini.filter(o => o.id !== 'OC-399').forEach(o => (o.id + CL(o.cli).nome).toLowerCase().includes(q) && out.push(['Ordine', o.id + ' · ' + o.stato, ['ordini', o.id]]));
  S.sped.forEach(s => (s.id + s.track + s.ord + s.corr).toLowerCase().includes(q) && out.push(['Spedizione', `${s.corr} ${s.track} · ${s.stato}`, ['spedizioni', s.id]]));
  Object.values(S.catalog).forEach(i => (i.c + i.n).toLowerCase().includes(q) && out.push(['Articolo', i.n, ['catalogo', i.c]]));
  const acts = [['Azione', 'Nuovo cliente rapido', 'nuovoCli'], ['Azione', 'Nuovo preventivo da modello', 'nuovoPv'], ['Azione', 'Nuovo trasferimento tra sedi', 'nuovoTr'], ['Azione', 'Registra una telefonata', 'regTel'], ['Azione', 'Nuova richiesta', 'nuovaRich'], ['Azione', 'Nuova trattativa', 'nuovaTratt'], ['Azione', 'Nuovo appuntamento', 'nuovoApp'], ['Azione', 'Nuovo ordine al fornitore', 'nuovoPO']];
  return out.filter(x => can(x[2][0])).slice(0, 8).concat(acts.filter(a => a[1].toLowerCase().includes(q) || !q));
}
function PalM() {
  const [q, setQ] = useState(''), [sel, setSel] = useState(0);
  const L = palItems(q), cur = Math.min(sel, L.length - 1);
  const pick = x => { if (!x) return; UI.modal = null; if (typeof x[2] === 'string') A[x[2]](); else go(x[2][0], x[2][1]); };
  return <Modal title="Cerca o fai"><div className="pal">
    <input autoFocus id="pal-in" placeholder="Cliente, PV, OC, tracking, articolo…" autoComplete="off" value={q} onChange={e => { setQ(e.target.value); setSel(0); }}
      onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setSel(Math.min(L.length - 1, cur + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setSel(Math.max(0, cur - 1)); } if (e.key === 'Enter') { e.preventDefault(); pick(L[cur]); } }} />
    <div>{L.length ? L.map((x, k) => <div key={k} className={'it ' + (k === cur ? 'sel' : '')} onClick={() => pick(x)}><Tag t={x[0]} c={x[0] === 'Azione' ? 'gry' : 'blu'} /><b>{x[1]}</b></div>) : <Empty>Nessun risultato</Empty>}</div>
  </div><div className="small mut" style={{ padding: '8px 0 0' }}>↑ ↓ per scegliere · Invio per aprire</div></Modal>;
}
