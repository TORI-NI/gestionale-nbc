'use client';
/* Componenti grafici riusabili (icone, etichette, campi, finestre, stepper, documenti) */
import { UI, commit } from '@/lib/store';
import { U, USERS, SST, SEXC, IT, CL, totals, recurring, price, eur, day, fmt, stTag } from '@/lib/core';

/* icone (tratto 1.8, 24×24) */
export const ICP = {
  dash: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  clienti: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
  richieste: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
  trattative: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="10" rx="1"/><rect x="17" y="4" width="4" height="13" rx="1"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  preventivi: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  catalogo: '<path d="M3 7l9-4 9 4-9 4-9-4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>',
  ordini: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4h6v3H9zM9 12h6M9 16h4"/>',
  magazzini: '<path d="M3 10l9-6 9 6v10H3z"/><path d="M7 20v-6h10v6M7 17h10"/>',
  spedizioni: '<path d="M2 6h11v10H2zM13 10h4l4 4v2h-8z"/><circle cx="6" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
  fornitori: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/>',
  assemblaggio: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9L7 7M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
  centralino: '<path d="M4 13a8 8 0 0116 0"/><rect x="3" y="13" width="4" height="6" rx="1.5"/><rect x="17" y="13" width="4" height="6" rx="1.5"/><path d="M19 19a4 4 0 01-4 3h-2"/>',
  integrazioni: '<path d="M9 3v4M15 3v4M7 7h10v4a5 5 0 01-10 0zM12 16v5"/>',
  fatturazione: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v4h16v-4"/>',
  impostazioni: '<path d="M4 6h10M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  registro: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  lavoro: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18"/>',
  assistenza: '<path d="M14.7 6.3a4 4 0 00-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 005.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  interventi: '<path d="M14.7 6.3a4 4 0 00-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 005.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  euro: '<path d="M17 6a7 7 0 100 12M4 10h9M4 14h9"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  dl: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  print: '<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3"/><rect x="7" y="14" width="10" height="7"/>',
  cloud: '<path d="M7 18a5 5 0 01-.5-10A6 6 0 0118 9a4.5 4.5 0 01-1 9z"/>',
  server: '<rect x="4" y="3" width="16" height="7" rx="1.5"/><rect x="4" y="14" width="16" height="7" rx="1.5"/><path d="M8 6.5h.01M8 17.5h.01"/>',
  scan: '<path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3M7 12h10"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/>',
  wa: '<path d="M4 20l1.5-4A8 8 0 1112 20a8 8 0 01-4-1z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/>',
  sync: '<path d="M4 12a8 8 0 0114-5l2 2M20 12a8 8 0 01-14 5l-2-2M20 4v5h-5M4 20v-5h5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5"/>',
  moon: '<path d="M20 14A8 8 0 1110 4a7 7 0 0010 10z"/>',
  bell: '<path d="M6 16V11a6 6 0 0112 0v5l2 2H4zM10 21h4"/>',
};
export const Ic = ({ k, style }) => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICP[k] || '' }} />;
const svg = h => <span style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: h }} />;
export const PC_SVG = '<svg viewBox="0 0 56 46"><rect x="16" y="2" width="24" height="40" rx="3" fill="#8fa2ba"/><rect x="19" y="6" width="18" height="3" rx="1" fill="#dfe6ef"/><circle cx="28" cy="34" r="3" fill="#dfe6ef"/></svg>';
export const MON_SVG = '<svg viewBox="0 0 56 46"><rect x="4" y="4" width="48" height="30" rx="3" fill="#8fa2ba"/><rect x="8" y="8" width="40" height="22" fill="#dfe6ef"/><rect x="24" y="34" width="8" height="6" fill="#8fa2ba"/><rect x="16" y="40" width="24" height="3" rx="1" fill="#8fa2ba"/></svg>';
export const PRN_SVG = '<svg viewBox="0 0 56 46"><rect x="14" y="4" width="28" height="12" fill="#dfe6ef" stroke="#8fa2ba"/><rect x="6" y="14" width="44" height="20" rx="3" fill="#8fa2ba"/><rect x="14" y="28" width="28" height="14" fill="#fff" stroke="#8fa2ba"/></svg>';
export const ART_SVG = '<svg viewBox="0 0 340 240" fill="none" stroke="#fff" stroke-width="2"><rect x="40" y="60" width="90" height="70" rx="10"/><rect x="150" y="30" width="120" height="90" rx="12"/><rect x="190" y="140" width="110" height="70" rx="10"/><rect x="60" y="150" width="100" height="60" rx="10"/><path d="M130 95h20M210 120v20M160 180h30M85 130v20"/><circle cx="210" cy="75" r="18"/><path d="M60 85h50M60 100h35M205 165h70M205 180h50"/></svg>';
export const Art = () => svg(ART_SVG);
export const ProdImg = ({ img }) => img === 'pc' ? svg(PC_SVG) : img === 'mon' ? svg(MON_SVG) : img === 'prn' ? svg(PRN_SVG) : null;

export const Tag = ({ t, c }) => <span className={`tag t-${c}`}>{t}</span>;
export const STag = ({ s }) => <Tag t={s} c={stTag(s)} />;
const AVC = ['#2e809d', '#7a4cc2', '#c2702e', '#2e9d5b', '#c23e5b', '#3b6fc4', '#8a6d1f', '#555'];
export function Av({ id }) {
  const u = U(id), k = USERS.findIndex(x => x.id === id);
  const ini = String(u.n).split(/[ .]+/).filter(Boolean).map(w => w[0]).join('').slice(0, 2);
  return <span className="av" style={{ background: AVC[(k < 0 ? 7 : k) % 8] }} title={u.n}>{ini}</span>;
}
export const AvN = ({ id }) => <><Av id={id} />{U(id).n}</>;
export const Kpi = ({ lab, val, sub, icon, col }) => (
  <div className="card"><div className="kc2"><div className="kic" style={{ background: `var(--${col})`, color: `var(--${col}k)` }}><Ic k={icon} /></div>
    <div><div className="lab">{lab}</div><div className="kpi">{val}</div>{sub !== undefined && sub !== '' && <div className="small mut">{sub}</div>}</div></div></div>
);
export const Btn = ({ type = 'button', cls = '', children, ...p }) => <button type={type} className={`btn ${cls}`} {...p}>{children}</button>;
export const Empty = ({ children, card }) => <div className={card ? 'card empty' : 'empty'}>{children}</div>;
export const Sp = () => <span className="sp" />;
export const Crumb = ({ children }) => <div className="crumb">{children}</div>;

/* campi dei moduli: leggono i valori con FormData (name) */
export const Inp = ({ l, name, v = '', t = 'text', ...p }) => (
  <div className="f"><label htmlFor={name}>{l}</label><input className="in" id={name} name={name} type={t} defaultValue={v} {...p} /></div>
);
export const Sel = ({ l, name, opts, cur, ...p }) => (
  <div className="f"><label htmlFor={name}>{l}</label><select className="in" id={name} name={name} defaultValue={cur ?? (Array.isArray(opts[0]) ? opts[0]?.[0] : opts[0])} {...p}>
    {opts.map(o => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>)}</select></div>
);
export const Ro = ({ l, children }) => <div className="f"><label>{l}</label><div className="in" style={{ display: 'flex', alignItems: 'center', background: 'var(--soft)', overflow: 'hidden', whiteSpace: 'nowrap' }}>{children}</div></div>;
export const Box = ({ l, children }) => <div className="f"><label>{l}</label><div className="in" style={{ display: 'flex', alignItems: 'center' }}>{children}</div></div>;
export const Sw = ({ on, label, onChange }) => <label className="sw" title={label}><input type="checkbox" checked={!!on} aria-label={label} onChange={e => onChange(e.target.checked)} /><span /></label>;
export const Tabs = ({ items, cur, onPick, idp, style }) => (
  <div className="tabs" style={style}>{items.map(([k, l]) => <button type="button" key={k} className={cur === k ? 'on' : ''} id={idp ? idp + k : undefined} onClick={() => onPick(k)}>{l}</button>)}</div>
);
export const Ok = ({ ok, children }) => <div className={ok ? 'ok-i' : 'ko-i'}>{ok ? '✓' : '✕'} <span style={{ color: 'var(--ink)', fontWeight: 400 }}>{children}</span></div>;

/* finestra modale: tutto il contenuto è un form, così i campi si leggono con FormData */
export const vals = e => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)); };
export function Modal({ title, wide, onSubmit, foot, children }) {
  const close = () => { UI.modal = null; commit({ save: false }); };
  return (
    <div className="ov" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <form className={`md ${wide ? 'wide' : ''}`} role="dialog" aria-label={typeof title === 'string' ? title : undefined} onSubmit={onSubmit || (e => e.preventDefault())}>
        <div className="mdh"><h2 style={{ margin: 0 }}>{title}</h2><button type="button" className="x" aria-label="Chiudi" onClick={close}>×</button></div>
        <div className="mdb">{children}</div>
        {foot && <div className="mdf">{foot}</div>}
      </form>
    </div>
  );
}

/* avanzamento della spedizione */
export function Stepper({ s, small }) {
  const i = SST.indexOf(s.stato), exc = SEXC.includes(s.stato);
  const last = exc ? Math.max(...s.ev.map(e => SST.indexOf(e[1]))) : i;
  return <div className="stp" style={small ? { margin: '6px 0' } : undefined}>{SST.map((x, k) =>
    <div key={x} data-n={k + 1} className={k < last || s.stato === 'Consegnato' ? 'done' : k === last ? (exc ? 'exc' : 'cur') : ''}>{small && k % 2 ? '' : x}</div>)}</div>;
}

/* anteprima del preventivo come arriva al cliente in PDF (i clienti non accedono al gestionale) */
export function Portale({ p }) {
  const t = totals(p), c = CL(p.cli), one = p.righe.filter(r => !recurring(r.code)), mon = p.righe.filter(r => recurring(r.code));
  return (
    <div className="portal"><div className="pbar"><Ic k="lock" style={{ width: 13, height: 13 }} /> {`Preventivo ${p.id} · PDF inviato via email a ${c.ref[0]?.[3] || c.email}`}</div>
      <div style={{ padding: 18 }} className="grid side2">
        <div>
          <div className="row" style={{ marginBottom: 10 }}><div style={{ width: 40, height: 40, borderRadius: 10, background: '#1e3a5f', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800 }}>BD</div><div><b>Bitrova Demo S.r.l.</b><div className="small mut">Preventivo {p.id} · versione {p.ver} · valido 30 giorni</div></div></div>
          <h1 style={{ fontSize: 19, marginBottom: 10 }}>Gentile {c.ref[0]?.[0] || c.nome}, ecco la nostra proposta</h1>
          {one.filter(r => IT(r.code).img).map(r => { const i = IT(r.code); return (
            <div key={r.code} className="card row" style={{ marginBottom: 8, flexWrap: 'nowrap' }}><div className="ph"><ProdImg img={i.img === 'pc' ? 'pc' : 'mon'} /></div><div><b>{r.qty} × {i.n}</b>{i.bom && <div className="small mut">{i.bom.map(([cc, q]) => `${q > 1 ? q + '× ' : ''}${IT(cc).n}`).join(' · ')}</div>}</div></div>); })}
          <table style={{ marginTop: 6 }}><thead><tr><th>Si paga una volta</th><th className="n">Importo</th></tr></thead><tbody>{one.map(r => <tr key={r.code}><td>{r.qty} × {IT(r.code).n}{r.sc ? ` (sconto ${r.sc}%)` : ''}</td><td className="n">{eur(price(r.code, p.listino) * r.qty * (1 - r.sc / 100))}</td></tr>)}</tbody></table>
          {mon.length > 0 && <table style={{ marginTop: 10 }}><thead><tr><th>Si paga ogni mese</th><th className="n">Canone</th></tr></thead><tbody>{mon.map(r => <tr key={r.code}><td>{r.qty} × {IT(r.code).n}</td><td className="n">{eur(price(r.code, p.listino) * r.qty)}</td></tr>)}</tbody></table>}
        </div>
        <div>
          <div className="card"><div className="lab">Totale da pagare all'ordine</div><div className="kpi">{eur(t.tot)}</div><div className="small mut">{eur(t.one)} + IVA 22%</div>{t.mon > 0 && <><div className="lab" style={{ marginTop: 10 }}>Poi ogni mese</div><div className="kpi" style={{ fontSize: 22 }}>{eur(t.mon)} <span className="small mut">+ IVA</span></div></>}</div>
          {p.stato === 'Accettato' && <div className="alert a-grn" style={{ marginTop: 10 }}>Accettato da {p.acc.nome} il {fmt(p.acc.q)} · {p.acc.via}</div>}
          <div className="card small" style={{ marginTop: 10 }}><b>Il suo referente</b><br />{U(p.resp).n}<br /><span className="mut">Consegna entro 10 giorni lavorativi · bonifico 30 gg d.f.f.m.</span></div>
        </div>
      </div>
    </div>
  );
}

/* documento di trasporto (D.P.R. 472/1996) */
function qr(s) {
  let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  let o = '<rect width="21" height="21" fill="#fff"/>';
  const fin = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7" fill="#152132"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" fill="#152132"/>`;
  o += fin(0, 0) + fin(14, 0) + fin(0, 14);
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) { if ((x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12)) continue; h = (h * 1103515245 + 12345) >>> 0; if ((h >> 16) & 1) o += `<rect x="${x}" y="${y}" width="1" height="1" fill="#152132"/>`; }
  return o;
}
export function DdtDoc({ d }) {
  return (
    <div className="ddt" id="ddt-doc">
      <div className="row" style={{ alignItems: 'flex-start' }}><div><div style={{ width: 44, height: 44, borderRadius: 10, background: '#1e3a5f', color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800 }}>BD</div></div>
        <div><h2>Documento di trasporto</h2><div>D.P.R. 472/1996 · N. <b>{d.num}</b> del <b>{day(d.data)}</b> ore {d.ora}</div></div><Sp />
        <svg width="88" height="88" viewBox="0 0 21 21" aria-label="Codice QR del DDT" dangerouslySetInnerHTML={{ __html: qr(d.num) }} /></div>
      <div className="grid g3" style={{ margin: '14px 0' }}>
        <div className="bx"><div className="lab">Mittente (cedente)</div><b>{d.mitt.nome}</b><br />{d.mitt.ind}<br />P.IVA {d.mitt.piva}</div>
        <div className="bx"><div className="lab">Destinatario (cessionario)</div><b>{d.dest.nome}</b><br />{d.dest.ind}<br />{d.dest.piva ? 'P.IVA ' + d.dest.piva : ' '}</div>
        <div className="bx"><div className="lab">Luogo di destinazione</div>{d.luogo}</div></div>
      <div className="grid g3" style={{ marginBottom: 14 }}>
        <div className="bx"><div className="lab">Causale del trasporto</div><b>{d.causale}</b></div>
        <div className="bx"><div className="lab">Incaricato del trasporto</div>{d.vettore}{d.track && <><br />Tracking {d.track}</>}</div>
        <div className="bx"><div className="lab">Riferimento</div>{d.rif}</div></div>
      <table><thead><tr><th>Codice</th><th>Descrizione (natura e qualità)</th><th>U.M.</th><th className="n">Quantità</th><th>Seriali</th></tr></thead>
        <tbody>{d.righe.map((r, k) => <tr key={k}><td>{r.code}</td><td>{r.desc}</td><td>PZ</td><td className="n">{r.qty}</td><td style={{ fontSize: 11 }}>{r.ser || '—'}</td></tr>)}</tbody></table>
      <div className="grid g4" style={{ marginTop: 14 }}><div className="bx"><div className="lab">Aspetto dei beni</div>{d.aspetto}</div><div className="bx"><div className="lab">Colli</div>{d.colli}</div><div className="bx"><div className="lab">Peso (kg)</div>{d.peso}</div><div className="bx"><div className="lab">Inizio trasporto</div>{day(d.data)} {d.ora}</div></div>
      <div className="grid g2" style={{ marginTop: 14 }}><div className="bx" style={{ height: 58 }}><div className="lab">Firma del conducente</div></div><div className="bx" style={{ height: 58 }}><div className="lab">Firma del destinatario</div></div></div>
    </div>
  );
}
export const xesc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
