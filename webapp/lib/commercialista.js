/* Trasmissione dei preventivi accettati al commercialista (il gestionale non emette fatture). Solo lato server.
   Prepara un file CSV apribile con Excel (una riga per voce) e un PDF per ogni preventivo, poi li trasmette
   sul canale scelto. Canale email/PEC: SMTP da .env.local (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM);
   senza SMTP, o in modalità demo, l'invio è SIMULATO e i file restano scaricabili. Ogni trasmissione è registrata. */
import { sql } from './db';

export const CANALI = {
  email: { nome: 'Email', attivo: true },
  pec: { nome: 'PEC', attivo: true },
  sftp: { nome: 'Cartella condivisa (SFTP)', attivo: false },
  api: { nome: 'Software del commercialista', attivo: false },
};
const mem = globalThis.__nbgComm || (globalThis.__nbgComm = { log: [] });

/* ---------- CSV per Excel: separatore ;  decimali con la virgola  UTF-8 con BOM ---------- */
const num = n => (Math.round(Number(n || 0) * 100) / 100).toFixed(2).replace('.', ',');
/* testo libero: se inizia con = + - @ TAB o a capo, Excel lo eseguirebbe come formula (CSV injection) → apostrofo davanti */
const testo = v => { const s = String(v ?? ''); return /^[=+\-@\t\r]/.test(s) ? "'" + s : s; };
const cella = v => { const s = String(v ?? ''); return /[;"\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
const COLONNE = ['Numero preventivo', 'Data accettazione', 'Accettato da', 'Ordine', 'Codice cliente', 'Cliente', 'Tipo cliente', 'Partita IVA', 'Codice fiscale', 'Codice SDI', 'PEC', 'Indirizzo', 'Email cliente',
  'Codice articolo', 'Descrizione', 'Tipo voce', 'Quantità', 'Prezzo unitario', 'Sconto %', 'Imponibile', 'Aliquota IVA %', 'IVA', 'Totale', 'Canone mensile'];
const dataIt = q => q ? new Date(q).toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';

export function creaCsv(pvs) {
  const righe = [COLONNE.join(';')];
  pvs.forEach(p => p.righe.forEach(r => righe.push([
    ...[p.id, dataIt(p.data), p.accettatoDa, p.ordine, p.cliente.cod, p.cliente.nome, p.cliente.tipo, p.cliente.piva, p.cliente.cf, p.cliente.sdi, p.cliente.pec, p.cliente.ind, p.cliente.email,
      r.codice, r.descr, r.tipo].map(testo), r.qty, num(r.prezzo), num(r.sconto), num(r.imponibile), num(r.ivaPct), num(r.iva), num(r.totale), r.ricorrente ? 'Sì' : 'No',
  ].map(cella).join(';'))));
  return '﻿' + righe.join('\r\n') + '\r\n';
}

/* ---------- PDF semplice (testo, A4) senza librerie esterne ---------- */
const WIN = { '€': 0x80, '’': 0x92, '‘': 0x91, '“': 0x93, '”': 0x94, '–': 0x96, '—': 0x97, '…': 0x85 };
const pdfTxt = s => Array.from(String(s ?? '')).map(ch => {
  const c = WIN[ch] ?? ch.charCodeAt(0);
  const b = c > 255 ? 63 : c; // carattere non disponibile → ?
  if (b === 40 || b === 41 || b === 92) return '\\' + String.fromCharCode(b);
  return b < 32 || b > 126 ? '\\' + b.toString(8).padStart(3, '0') : String.fromCharCode(b);
}).join('');
const eur = n => '€ ' + Number(n || 0).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const taglia = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

export function creaPdf(p, azienda) {
  const pagine = []; let ops = [], y = 800;
  const t = (x, s, size = 10, bold = false) => ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x} ${y} Td (${pdfTxt(s)}) Tj ET`);
  const riga = () => ops.push(`0.8 G 40 ${y - 4} m 555 ${y - 4} l S 0 G`);
  const nuova = () => { pagine.push(ops.join('\n')); ops = []; y = 800; };
  const scendi = h => { y -= h; if (y < 70) nuova(); };
  t(40, azienda.nome, 15, true); scendi(16); t(40, azienda.ind + ' · P.IVA ' + azienda.piva, 9); scendi(30);
  t(40, `Preventivo ${p.id}`, 14, true); t(360, `Accettato il ${dataIt(p.data)}`, 10); scendi(16);
  t(40, `Ordine collegato: ${p.ordine || '—'} · accettato da ${p.accettatoDa || '—'}`, 9); scendi(26);
  t(40, 'Cliente', 10, true); scendi(14);
  [p.cliente.nome, p.cliente.ind, [p.cliente.piva && 'P.IVA ' + p.cliente.piva, p.cliente.cf && 'C.F. ' + p.cliente.cf].filter(Boolean).join(' · '),
    [p.cliente.sdi && 'SDI ' + p.cliente.sdi, p.cliente.pec && 'PEC ' + p.cliente.pec].filter(Boolean).join(' · '), p.cliente.email].filter(Boolean).forEach(l => { t(40, l, 9); scendi(12); });
  scendi(14);
  t(40, 'Codice', 9, true); t(115, 'Descrizione', 9, true); t(345, 'Q.tà', 9, true); t(380, 'Prezzo', 9, true); t(440, 'Sc.%', 9, true); t(480, 'Imponibile', 9, true); riga(); scendi(16);
  p.righe.forEach(r => {
    t(40, taglia(r.codice, 12), 9); t(115, taglia(r.descr + (r.ricorrente ? ' (mensile)' : ''), 42), 9); t(350, String(r.qty), 9); t(380, eur(r.prezzo), 9); t(445, num(r.sconto), 9); t(480, eur(r.imponibile), 9);
    scendi(14);
  });
  riga(); scendi(18);
  t(360, 'Imponibile', 10); t(470, eur(p.totali.imponibile), 10); scendi(14);
  t(360, 'IVA', 10); t(470, eur(p.totali.iva), 10); scendi(14);
  t(360, 'Totale', 11, true); t(470, eur(p.totali.totale), 11, true); scendi(14);
  if (p.totali.mensile) { t(360, 'Canoni mensili', 9); t(470, eur(p.totali.mensile) + ' + IVA', 9); scendi(14); }
  scendi(20); t(40, 'Documento per il commercialista: non è una fattura.', 8); scendi(12);
  nuova();
  /* oggetti: 1 catalogo, 2 pagine, 3-4 font, poi per ogni pagina: pagina + contenuto */
  const objs = [];
  const kids = pagine.map((_, i) => `${5 + i * 2} 0 R`).join(' ');
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pagine.length} >>`;
  objs[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
  objs[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
  pagine.forEach((c, i) => {
    objs[5 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`;
    objs[6 + i * 2] = `<< /Length ${Buffer.byteLength(c, 'latin1')} >>\nstream\n${c}\nendstream`;
  });
  let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'; const off = [];
  for (let i = 1; i < objs.length; i++) { off[i] = Buffer.byteLength(out, 'latin1'); out += `${i} 0 obj\n${objs[i]}\nendobj\n`; }
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n` + off.slice(1).map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}

/* ---------- trasmissione ---------- */
const smtpPronto = () => !!(process.env.SMTP_HOST && process.env.SMTP_FROM);

export async function trasmetti({ canale, dest, pvs, azienda, utente, demo }) {
  const quando = Date.now(), giorno = new Date(quando).toISOString().slice(0, 10);
  const files = [{ filename: `preventivi-${giorno}.csv`, content: Buffer.from(creaCsv(pvs), 'utf8'), contentType: 'text/csv; charset=utf-8' },
    ...pvs.map(p => ({ filename: `${p.id}.pdf`, content: creaPdf(p, azienda), contentType: 'application/pdf' }))];
  let esito, simulato = true;
  if (!CANALI[canale]?.attivo) throw new Error('Canale non ancora configurato');
  if (!demo && smtpPronto()) {
    const nodemailer = (await import('nodemailer')).default;
    const tr = nodemailer.createTransport({ host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 465), secure: Number(process.env.SMTP_PORT || 465) === 465, auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined });
    const info = await tr.sendMail({
      from: process.env.SMTP_FROM, to: dest, subject: `${azienda.nome} · preventivi accettati (${pvs.length}) · ${giorno}`,
      text: `Buongiorno,\nin allegato ${pvs.length} preventivi accettati: il file CSV si apre con Excel (una riga per voce) e c'è un PDF per ogni preventivo.\n\n${pvs.map(p => `${p.id} · ${p.cliente.nome} · totale ${eur(p.totali.totale)}`).join('\n')}\n\n${azienda.nome}`,
      attachments: files.map(f => ({ filename: f.filename, content: f.content, contentType: f.contentType })),
    });
    esito = `Inviato via ${CANALI[canale].nome} a ${dest} · id messaggio ${info.messageId || '—'}`; simulato = false;
  } else {
    esito = `Invio via ${CANALI[canale].nome} a ${dest} SIMULATO (${demo ? 'ambiente demo' : 'server di posta non configurato'})`;
  }
  const rec = { q: quando, canale: CANALI[canale].nome, dest, preventivi: pvs.map(p => p.id), file: files.map(f => f.filename), esito, simulato, utente };
  const q = sql();
  if (q) await q`insert into trasmissioni_commercialista (canale, destinatario, preventivi, file, esito, simulato, utente) values (${rec.canale}, ${dest}, ${JSON.stringify(rec.preventivi)}::jsonb, ${JSON.stringify(rec.file)}::jsonb, ${esito}, ${simulato}, ${utente})`;
  else { mem.log.unshift(rec); mem.log.length = Math.min(mem.log.length, 200); }
  return { ...rec, allegati: files.map(f => ({ nome: f.filename, tipo: f.contentType, base64: f.content.toString('base64') })) };
}

export async function listTrasmissioni() {
  const q = sql(); if (!q) return mem.log;
  const r = await q`select extract(epoch from quando) * 1000 as q, canale, destinatario as dest, preventivi, file, esito, simulato, utente from trasmissioni_commercialista order by quando desc limit 200`;
  return r.map(x => ({ ...x, q: Number(x.q) }));
}
