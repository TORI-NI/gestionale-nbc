/* "Lavora con noi": posizioni aperte (pubbliche) e candidature ricevute (solo staff). Solo lato server.
   Con il database usa le tabelle posizioni_lavoro e candidature; senza, la memoria del server con dati di esempio. */
import { sql } from './db';

const POS_ESEMPIO = [
  { id: 'tec-hw', titolo: 'Tecnico hardware e assemblaggio', sede: 'Centrale · Firenze', tipo: 'Tempo pieno', descrizione: 'Assembli e collaudi workstation e server su misura, installi sistemi e segui l\'assistenza presso i clienti.', requisiti: ['Esperienza con montaggio PC e diagnostica', 'Conoscenza di Windows e reti di base', 'Patente B'], attiva: true, ordine: 1 },
  { id: 'comm-b2b', titolo: 'Commerciale B2B', sede: 'Sede 2 · Prato', tipo: 'Tempo pieno', descrizione: 'Segui aziende e studi professionali dal primo contatto al preventivo, insieme ai tecnici.', requisiti: ['Esperienza di vendita a aziende', 'Passione per la tecnologia', 'Buon uso di Excel e CRM'], attiva: true, ordine: 2 },
  { id: 'mag-log', titolo: 'Magazziniere e logistica', sede: 'Sede 3 · Campi Bisenzio', tipo: 'Tempo pieno', descrizione: 'Ricevi la merce, gestisci giacenze e trasferimenti tra le sedi, prepari le spedizioni con i corrieri.', requisiti: ['Precisione e organizzazione', 'Uso di lettore barcode e gestionale', 'Patentino muletto gradito'], attiva: true, ordine: 3 },
  { id: 'stage-amm', titolo: 'Stage in amministrazione', sede: 'Centrale · Firenze', tipo: 'Stage 6 mesi', descrizione: 'Affianchi l\'amministrazione su fatture, documenti di trasporto e rapporti con il commercialista.', requisiti: ['Diploma o laurea in ambito economico', 'Buon uso del pacchetto Office'], attiva: true, ordine: 4 },
];
const CAND_ESEMPIO = [
  { id: 'CV-0002', q: Date.now() - 864e5 * 2, pos: 'tec-hw', posT: 'Tecnico hardware e assemblaggio', nome: 'Luca Esempio (DEMO)', email: 'luca.esempio@esempio.it', tel: '000 000 0001', citta: 'Città Demo', link: '', msg: 'Candidatura dimostrativa: profilo inventato per mostrare il funzionamento.', stato: 'Nuova', note: '' },
  { id: 'CV-0001', q: Date.now() - 864e5 * 6, pos: 'comm-b2b', posT: 'Commerciale B2B', nome: 'Giulia Prova (DEMO)', email: 'giulia.prova@esempio.it', tel: '', citta: 'Città Demo', link: 'https://www.esempio.it/cv-demo', msg: 'Candidatura dimostrativa: profilo inventato per mostrare il funzionamento.', stato: 'Colloquio', note: 'Colloquio fissato con M. Bianchi' },
];
const mem = globalThis.__nbgLavoro || (globalThis.__nbgLavoro = { pos: POS_ESEMPIO.map(p => ({ ...p })), cand: CAND_ESEMPIO.map(c => ({ ...c })), seq: 2, ip: {} });

export const STATI_CAND = ['Nuova', 'In valutazione', 'Colloquio', 'Assunta', 'Scartata'];

/* ---------- posizioni ---------- */
export async function listPosizioni({ tutte = false } = {}) {
  const q = sql();
  if (!q) return mem.pos.filter(p => tutte || p.attiva).sort((a, b) => a.ordine - b.ordine);
  const r = tutte ? await q`select * from posizioni_lavoro order by ordine, titolo` : await q`select * from posizioni_lavoro where attiva order by ordine, titolo`;
  return r.map(x => ({ id: x.id, titolo: x.titolo, sede: x.sede, tipo: x.tipo, descrizione: x.descrizione, requisiti: x.requisiti || [], attiva: x.attiva, ordine: x.ordine }));
}
export async function salvaPosizione(p) {
  const q = sql();
  const x = {
    id: p.id || ('pos-' + Date.now().toString(36)), titolo: txt(p.titolo, 120), sede: txt(p.sede, 80), tipo: txt(p.tipo, 60),
    descrizione: txt(p.descrizione, 1500), requisiti: (Array.isArray(p.requisiti) ? p.requisiti : []).map(r => txt(r, 200)).filter(Boolean).slice(0, 12),
    attiva: p.attiva !== false, ordine: Number(p.ordine) || 99,
  };
  if (!x.titolo) throw new Error('Il titolo è obbligatorio');
  if (!q) { const i = mem.pos.findIndex(y => y.id === x.id); if (i >= 0) mem.pos[i] = x; else mem.pos.push(x); return x; }
  await q`insert into posizioni_lavoro (id, titolo, sede, tipo, descrizione, requisiti, attiva, ordine)
          values (${x.id}, ${x.titolo}, ${x.sede}, ${x.tipo}, ${x.descrizione}, ${JSON.stringify(x.requisiti)}::jsonb, ${x.attiva}, ${x.ordine})
          on conflict (id) do update set titolo = excluded.titolo, sede = excluded.sede, tipo = excluded.tipo, descrizione = excluded.descrizione,
          requisiti = excluded.requisiti, attiva = excluded.attiva, ordine = excluded.ordine`;
  return x;
}

/* ---------- candidature ---------- */
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function txt(v, max) { return String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max); }

/* limite semplice contro l'invio ripetuto: 5 candidature ogni 10 minuti per indirizzo */
export function troppe(ip) {
  const t = Date.now(), l = (mem.ip[ip] || []).filter(x => t - x < 600000);
  mem.ip[ip] = l;
  if (l.length >= 5) return true;
  l.push(t); return false;
}

export async function nuovaCandidatura(b) {
  const c = {
    pos: txt(b.pos, 60), nome: txt(b.nome, 120), email: txt(b.email, 160).toLowerCase(), tel: txt(b.tel, 40),
    citta: txt(b.citta, 80), link: txt(b.link, 300), msg: txt(b.msg, 3000),
  };
  if (c.nome.length < 3) return { err: 'Scriva nome e cognome.' };
  if (!MAIL.test(c.email)) return { err: 'L\'indirizzo email non sembra corretto.' };
  if (c.link && !/^https?:\/\/\S+$/i.test(c.link)) return { err: 'Il link al curriculum deve iniziare con https://' };
  if (!b.consenso) return { err: 'Serve il consenso al trattamento dei dati per inviare la candidatura.' };
  const pos = (await listPosizioni()).find(p => p.id === c.pos);
  c.posT = pos ? pos.titolo : 'Candidatura spontanea';
  if (!pos) c.pos = '';
  const q = sql();
  if (!q) { mem.seq++; const x = { id: 'CV-' + String(mem.seq).padStart(4, '0'), q: Date.now(), ...c, stato: 'Nuova', note: '' }; mem.cand.unshift(x); return { ok: x.id }; }
  const r = await q`insert into candidature (posizione_id, posizione_titolo, nome, email, telefono, citta, link_cv, messaggio, consenso)
                    values (${c.pos || null}, ${c.posT}, ${c.nome}, ${c.email}, ${c.tel}, ${c.citta}, ${c.link}, ${c.msg}, true) returning id`;
  return { ok: 'CV-' + String(r[0].id).padStart(4, '0') };
}

export async function listCandidature() {
  const q = sql(); if (!q) return mem.cand;
  const r = await q`select id, extract(epoch from quando) * 1000 as q, posizione_id as pos, posizione_titolo as "posT", nome, email, telefono as tel,
                    citta, link_cv as link, messaggio as msg, stato, note from candidature order by quando desc limit 500`;
  return r.map(x => ({ ...x, id: 'CV-' + String(x.id).padStart(4, '0'), q: Number(x.q) }));
}

export async function aggiornaCandidatura(id, { stato, note }) {
  if (stato && !STATI_CAND.includes(stato)) throw new Error('Stato non valido');
  const q = sql();
  if (!q) { const c = mem.cand.find(x => x.id === id); if (!c) return false; if (stato) c.stato = stato; if (note !== undefined) c.note = txt(note, 1000); return true; }
  const n = parseInt(String(id).replace(/\D/g, ''), 10);
  if (stato) await q`update candidature set stato = ${stato} where id = ${n}`;
  if (note !== undefined) await q`update candidature set note = ${txt(note, 1000)} where id = ${n}`;
  return true;
}
