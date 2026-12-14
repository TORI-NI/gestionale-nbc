'use client';
/* Home del gestionale (uso interno): Assistenza tecnica per i dipendenti, Lavora con noi e accesso al gestionale.
   I clienti non accedono: l'assistenza tecnica si apre solo dopo l'accesso dello staff.
   La candidatura usa la stessa API che userà il sito vetrina (/api/pubblico/candidature). */
import { useEffect, useState } from 'react';
import { UI, commit } from '@/lib/store';
import { can } from '@/lib/core';
import { Ic, Art, Tag, Btn } from './ui';

const VANTAGGI = [
  ['Formazione continua', 'Corsi e certificazioni sui prodotti che vendiamo e installiamo.'],
  ['Squadra vicina', 'Quattro sedi tra Firenze, Prato e Pistoia: lavori vicino a casa.'],
  ['Strumenti moderni', 'Un gestionale unico, dal primo contatto alla consegna.'],
];
const USI_AT = [
  ['clienti', 'Richieste dei clienti', 'Al banco, al telefono o per email: registri la richiesta e il cliente riceve il codice pratica.'],
  ['interventi', 'Lavori in laboratorio e dal cliente', 'Riparazioni, installazioni, upgrade e PC su misura, con tecnico, data e ore lavorate.'],
  ['assistenza', 'Supporto interno', 'Un PC, una stampante o la rete dell\'azienda non funziona? Apri la richiesta per i tecnici.'],
];

const vai = id => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
/* entra nel gestionale; con dopo = 'nuovo-int' apre subito una nuova richiesta di assistenza */
export const apriGestionale = dopo => {
  if (UI.me) {
    UI.sito = false;
    if (dopo === 'nuovo-int' || dopo === 'interventi') {
      if (can('interventi')) { UI.view = 'interventi'; UI.sel = null; UI.apriNuovoInt = dopo === 'nuovo-int'; }
      else { UI.view = 'dash'; UI.avvisoHome = 'Il tuo ruolo non gestisce gli interventi: chiedi a un tecnico o all\'accettazione.'; }
    }
  } else { UI.page = 'login'; UI.dopoLogin = dopo || null; }
  commit({ save: false }); window.scrollTo(0, 0);
};

export function Home() {
  const [pos, setPos] = useState(null);
  const [scelta, setScelta] = useState('');
  useEffect(() => { if (location.hash === '#lavora') setTimeout(() => vai('lavora'), 300); }, []);
  useEffect(() => { fetch('/api/pubblico/posizioni').then(r => r.json()).then(j => setPos(j.posizioni || [])).catch(() => setPos([])); }, []);
  const candidati = id => { setScelta(id); vai('candidatura'); setTimeout(() => document.getElementById('cv-nome')?.focus({ preventScroll: true }), 500); };
  const tema = () => { UI.theme = UI.theme === 'dark' ? 'light' : 'dark'; commit({ save: false }); };

  return <div className="home">
    <header className="hnav">
      <a href="#" className="logo" style={{ padding: 0, color: 'inherit', textDecoration: 'none' }} onClick={e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}><i style={{ color: '#fff' }}>BD</i><div>Bitrova Demo<small>Area interna{UI.demo && <span className="demo-b">DEMO</span>}</small></div></a>
      <nav className="hlinks" aria-label="Sezioni della home">
        <a href="#" className="hl-home" onClick={e => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Home</a>
        <a href="#assistenza" onClick={e => { e.preventDefault(); vai('assistenza'); }}>Assistenza tecnica</a>
        <a href="#lavora" onClick={e => { e.preventDefault(); vai('lavora'); }}>Lavora con noi</a>
      </nav>
      <span style={{ flex: 1 }} />
      <button type="button" className="btn" title="Tema chiaro/scuro" aria-label="Tema chiaro o scuro" onClick={tema}><Ic k={UI.theme === 'dark' ? 'sun' : 'moon'} /></button>
      <Btn id="btn-home-accedi" cls="pri" onClick={() => apriGestionale()}><Ic k="lock" /> {UI.me ? 'Apri' : 'Accedi'}<span className="hide-m">&nbsp;al gestionale</span></Btn>
    </header>

    <section className="hhero">
      <div className="hwrap hhero-in">
        <div>
          <h1>Il gestionale di Bitrova Demo S.r.l.</h1>
          <p>Area riservata a dipendenti e titolare: preventivi, ordini, magazzini, assemblaggio e assistenza tecnica in un'unica scheda. I clienti non accedono.</p>
          <div className="row" style={{ marginTop: 18, gap: 10 }}>
            <button type="button" className="btn hbtn-w" id="btn-hero-accedi" onClick={() => apriGestionale()}><Ic k="lock" /> {UI.me ? 'Apri il gestionale' : 'Accedi al gestionale'}</button>
            <button type="button" className="btn hbtn-o" id="btn-hero-assistenza" onClick={() => vai('assistenza')}>Assistenza tecnica</button>
          </div>
        </div>
        <div className="hart"><Art /></div>
      </div>
    </section>

    <section className="hsec" id="assistenza"><div className="hwrap">
      <div className="hhead"><Tag t="Per i dipendenti" c="blu" /><h2 style={{ marginTop: 8 }}>Assistenza tecnica</h2><p className="mut">Apri e segui le richieste di assistenza: quelle dei clienti e i problemi interni dell'azienda. Serve l'accesso personale.</p></div>
      <div className="grid g3" style={{ marginBottom: 18 }}>{USI_AT.map(u => <div className="card hcard" key={u[1]}><span className="hic"><Ic k={u[0]} /></span><h3>{u[1]}</h3><p className="mut">{u[2]}</p></div>)}</div>
      <div className="hassist">
        <div className="card"><h3 style={{ marginTop: 0 }}>Come funziona</h3><ol className="hsteps">
          <li><b>Apri la richiesta</b><span className="mut small">Chi, quale dispositivo, cosa serve e dove: nasce un codice pratica AT.</span></li>
          <li><b>Il tecnico la prende in carico</b><span className="mut small">Assegnazione, data dell'intervento e stato sempre visibili a tutto lo staff.</span></li>
          <li><b>Ore e note restano registrate</b><span className="mut small">Ogni passaggio entra nello storico; il cliente viene aggiornato via email o telefono.</span></li></ol></div>
        <div className="card" style={{ alignSelf: 'start' }}><h3 style={{ marginTop: 0 }}>Da dove vuoi partire?</h3>
          <p className="mut small" style={{ marginTop: 0 }}>{UI.me ? 'Sei già dentro: si apre subito.' : 'Ti chiediamo prima le credenziali personali, poi si apre subito.'}</p>
          <div className="grid" style={{ gap: 8 }}>
            <Btn cls="pri" id="btn-home-nuovo-int" onClick={() => apriGestionale('nuovo-int')}><Ic k="assistenza" /> Apri una richiesta di assistenza</Btn>
            <Btn id="btn-home-interventi" onClick={() => apriGestionale('interventi')}><Ic k="interventi" /> Vedi gli interventi in corso</Btn>
          </div></div>
      </div>
    </div></section>

    <section className="hsec hsoft" id="lavora"><div className="hwrap">
      <div className="hhead"><Tag t="Stiamo assumendo" c="grn" /><h2 style={{ marginTop: 8 }}>Lavora con noi</h2><p className="mut">Cerchiamo persone curiose e precise che vogliano crescere con noi. Scegli una posizione aperta oppure inviaci una candidatura spontanea.</p></div>
      <div className="grid g3" style={{ marginBottom: 18 }}>{VANTAGGI.map(v => <div className="hvan" key={v[0]}><b>{v[0]}</b><span className="mut small">{v[1]}</span></div>)}</div>

      <div className="grid g2" id="posizioni">
        {pos === null ? <div className="card mut">Caricamento delle posizioni…</div>
          : pos.map(p => <div className="card hpos" key={p.id} id={'pos-' + p.id}>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}><Tag t={p.sede} c="blu" /><Tag t={p.tipo} c="gry" /></div>
            <h3>{p.titolo}</h3><p className="mut" style={{ margin: '0 0 8px' }}>{p.descrizione}</p>
            {p.requisiti?.length > 0 && <ul className="hreq">{p.requisiti.map((r, i) => <li key={i}>{r}</li>)}</ul>}
            <Btn cls="pri sm" onClick={() => candidati(p.id)}>Candidati</Btn>
          </div>)}
        <div className="card hpos hspont"><h3>Candidatura spontanea</h3><p className="mut" style={{ margin: '0 0 8px' }}>Non trovi la posizione giusta? Raccontaci chi sei: valutiamo ogni profilo per le prossime selezioni.</p><Btn cls="sm" onClick={() => candidati('')}>Invia la candidatura</Btn></div>
      </div>

      <FormCandidatura pos={pos || []} scelta={scelta} setScelta={setScelta} />
    </div></section>

    <footer className="hfoot"><div className="hwrap row" style={{ flexWrap: 'wrap', gap: 10 }}>
      <span>© {new Date().getFullYear()} Bitrova Demo S.r.l. · uso interno</span><span style={{ flex: 1 }} />
      <a href="#" onClick={e => { e.preventDefault(); apriGestionale(); }}>Accesso personale</a>
    </div></footer>
  </div>;
}

function FormCandidatura({ pos, scelta, setScelta }) {
  const [st, setSt] = useState({ invio: false, err: '', ok: '' });
  const invia = async e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(e.currentTarget).entries());
    setSt({ invio: true, err: '', ok: '' });
    try {
      const r = await fetch('/api/pubblico/candidature', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...f, pos: scelta, consenso: f.consenso === 'on' }) });
      const j = await r.json();
      if (!r.ok) return setSt({ invio: false, err: j.error || 'Invio non riuscito', ok: '' });
      e.target.reset(); setScelta('');
      setSt({ invio: false, err: '', ok: j.ok });
    } catch { setSt({ invio: false, err: 'Connessione non riuscita: riprovi tra poco.', ok: '' }); }
  };
  return <form className="card hform" id="candidatura" onSubmit={invia} noValidate>
    <h3 style={{ marginTop: 0 }}>Invia la tua candidatura</h3>
    {st.ok ? <div className="alert a-grn" id="cv-ok">Grazie! Abbiamo ricevuto la candidatura ({st.ok}). Ti risponderemo via email entro 10 giorni lavorativi.<div style={{ marginTop: 8 }}><Btn cls="sm" onClick={() => setSt({ invio: false, err: '', ok: '' })}>Invia un'altra candidatura</Btn></div></div> : <>
      {st.err && <div className="alert a-red" id="cv-err">{st.err}</div>}
      <div className="grid g2">
        <div className="f"><label htmlFor="cv-pos">Posizione</label><select className="in" id="cv-pos" value={scelta} onChange={e => setScelta(e.target.value)}><option value="">Candidatura spontanea</option>{pos.map(p => <option key={p.id} value={p.id}>{p.titolo} · {p.sede}</option>)}</select></div>
        <div className="f"><label htmlFor="cv-nome">Nome e cognome *</label><input className="in" id="cv-nome" name="nome" autoComplete="name" required maxLength={120} /></div>
        <div className="f"><label htmlFor="cv-email">Email *</label><input className="in" id="cv-email" name="email" type="email" autoComplete="email" required maxLength={160} /></div>
        <div className="f"><label htmlFor="cv-tel">Telefono</label><input className="in" id="cv-tel" name="tel" type="tel" autoComplete="tel" maxLength={40} /></div>
        <div className="f"><label htmlFor="cv-citta">Città</label><input className="in" id="cv-citta" name="citta" autoComplete="address-level2" maxLength={80} /></div>
        <div className="f"><label htmlFor="cv-link">Link al curriculum o profilo LinkedIn</label><input className="in" id="cv-link" name="link" type="url" placeholder="https://" maxLength={300} /></div>
      </div>
      <div className="f" style={{ marginTop: 10 }}><label htmlFor="cv-msg">Presentati in poche righe</label><textarea className="in" id="cv-msg" name="msg" rows={4} style={{ height: 100 }} maxLength={3000} /></div>
      <input type="text" name="sito" tabIndex={-1} autoComplete="off" aria-hidden="true" className="htrap" />
      <label className="row small" style={{ marginTop: 10, gap: 8, alignItems: 'flex-start' }}><input type="checkbox" name="consenso" id="cv-ok-privacy" style={{ marginTop: 3 }} /><span>Acconsento al trattamento dei miei dati personali per la selezione del personale, secondo il Regolamento UE 2016/679 (GDPR). I dati sono conservati per 24 mesi. *</span></label>
      <div className="row" style={{ marginTop: 12 }}><button type="submit" className="btn pri" id="btn-cv" disabled={st.invio}>{st.invio ? 'Invio in corso…' : 'Invia candidatura'}</button><span className="small mut">* campi obbligatori</span></div>
    </>}
  </form>;
}
