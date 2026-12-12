/* Assistenza tecnica: richieste aperte dal sito (o dallo staff) che diventano interventi nel gestionale.
   Il cliente non accede al gestionale: riceve il codice pratica e gli aggiornamenti via email o telefono. Solo lato server.
   Con il database usa la tabella interventi; senza, la memoria del server con richieste di esempio (dati fittizi). */
import { sql } from './db';

export const TIPI_AT = ['Riparazione PC o portatile', 'Installazione software', 'Montaggio o upgrade componenti', 'PC desktop su misura', 'Rete, stampanti e periferiche', 'Supporto interno (PC o rete dell\'azienda)', 'Altro'];
export const LUOGHI_AT = ['Porto il dispositivo in laboratorio', 'Intervento presso la mia sede', 'Sede NB Computers (interno)'];
export const STATI_AT = ['Richiesto', 'Pianificato', 'In corso', 'In attesa di ricambi', 'Completato', 'Chiuso'];

const ora = () => Date.now();
const G = 864e5;
const ESEMPI = () => [
  { codice: 'AT-2026-0003', q: ora() - G * 0.2, origine: 'Banco', nome: 'Carla Esempio (DEMO)', email: 'carla.esempio@esempio.it', tel: '000 000 0011', azienda: '', tipo: 'Riparazione PC o portatile', disp: 'Portatile 15" (demo)', seriale: '', luogo: 'Porto il dispositivo in laboratorio', sede: 'Centrale', descr: 'Il portatile si spegne da solo dopo pochi minuti.', stato: 'Richiesto', tec: '', data: '', notaCli: '', noteInt: '', ore: [], ev: [[ora() - G * 0.2, 'Richiesto', 'Richiesta registrata al banco']] },
  { codice: 'AT-2026-0002', q: ora() - G * 2, origine: 'Email', nome: 'Paolo Prova (DEMO)', email: 'paolo.prova@esempio.it', tel: '000 000 0012', azienda: 'Studio Demo', tipo: 'Montaggio o upgrade componenti', disp: 'PC desktop ufficio (demo)', seriale: 'SN-DEMO-0002', luogo: 'Porto il dispositivo in laboratorio', sede: 'Sede 2', descr: 'Aggiungere 16 GB di RAM e un SSD da 1 TB.', stato: 'In corso', tec: 'lm', data: new Date(ora() + G).toISOString().slice(0, 10), notaCli: 'Ricambi arrivati, montaggio in corso.', noteInt: '', ore: [[ora() - G, 'lm', 1.5, 'Diagnosi e preventivo ricambi']], ev: [[ora() - G * 2, 'Richiesto', 'Richiesta arrivata via email'], [ora() - G * 1.5, 'Pianificato', 'Assegnato a L. Marini'], [ora() - G, 'In corso', 'Ricambi arrivati, montaggio in corso.']] },
  { codice: 'AT-2026-0001', q: ora() - G * 6, origine: 'Telefono', nome: 'Anna Campione (DEMO)', email: 'anna.campione@esempio.it', tel: '000 000 0013', azienda: 'Alfa Impianti Demo Srl', tipo: 'Installazione software', disp: '5 postazioni ufficio (demo)', seriale: '', luogo: 'Intervento presso la mia sede', sede: 'Centrale', descr: 'Installazione Microsoft 365 e configurazione posta su 5 PC.', stato: 'Completato', tec: 'lm', data: new Date(ora() - G * 3).toISOString().slice(0, 10), notaCli: 'Installazione completata su tutte le postazioni.', noteInt: 'Da trasmettere al commercialista con l\'ordine OC-401', ore: [[ora() - G * 3, 'lm', 3, 'Installazione e configurazione in sede']], ev: [[ora() - G * 6, 'Richiesto', 'Richiesta registrata al telefono'], [ora() - G * 5, 'Pianificato', 'Assegnato a L. Marini'], [ora() - G * 3, 'Completato', 'Installazione completata su tutte le postazioni.']] },
];
const mem = globalThis.__nbgAssist || (globalThis.__nbgAssist = { list: ESEMPI(), seq: 3, ip: {} });

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const txt = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);

/* limite contro invii e tentativi ripetuti: 8 ogni 10 minuti per indirizzo */
export function troppe(ip, k = 'x') {
  const t = Date.now(), key = k + ip, l = (mem.ip[key] || []).filter(x => t - x < 600000);
  mem.ip[key] = l;
  if (l.length >= 8) return true;
  l.push(t); return false;
}

const fromRow = x => ({
  codice: x.codice, q: new Date(x.creato_il).getTime(), origine: x.origine, nome: x.nome_richiedente, email: x.email_richiedente, tel: x.telefono_richiedente, azienda: x.azienda_richiedente,
  tipo: x.tipo, disp: x.dispositivo, seriale: x.seriale, luogo: x.luogo, sede: x.sede, descr: x.descrizione, stato: x.stato, tec: x.tecnico_id || '', data: x.data_pianificata ? String(x.data_pianificata).slice(0, 10) : '',
  notaCli: x.nota_cliente || '', noteInt: x.note_interne || '', ore: x.ore || [], ev: x.storico || [],
});

export async function nuovaRichiesta(b, origine = 'Sito') {
  const r = {
    nome: txt(b.nome, 120), email: txt(b.email, 160).toLowerCase(), tel: txt(b.tel, 40), azienda: txt(b.azienda, 120),
    tipo: TIPI_AT.includes(b.tipo) ? b.tipo : 'Altro', disp: txt(b.disp, 160), seriale: txt(b.seriale, 80),
    luogo: LUOGHI_AT.includes(b.luogo) ? b.luogo : LUOGHI_AT[0], sede: txt(b.sede, 40) || 'Centrale', descr: txt(b.descr, 3000),
  };
  if (r.nome.length < 3) return { err: 'Scriva nome e cognome.' };
  if (!MAIL.test(r.email)) return { err: 'L\'indirizzo email non sembra corretto.' };
  if (r.descr.length < 10) return { err: 'Descriva il problema in almeno qualche parola.' };
  if (origine === 'Sito' && !b.consenso) return { err: 'Serve il consenso al trattamento dei dati per aprire la richiesta.' };
  const anno = new Date().getFullYear(), ev = [[Date.now(), 'Richiesto', origine === 'Sito' ? 'Richiesta arrivata dal sito vetrina' : 'Richiesta registrata dallo staff (' + origine.toLowerCase() + ')']];
  const q = sql();
  if (!q) {
    mem.seq++; const codice = `AT-${anno}-${String(mem.seq).padStart(4, '0')}`;
    mem.list.unshift({ codice, q: Date.now(), origine, ...r, stato: 'Richiesto', tec: '', data: '', notaCli: '', noteInt: '', ore: [], ev });
    return { ok: codice };
  }
  const n = await q`select count(*)::int + 1 as n from interventi where extract(year from creato_il) = ${anno}`;
  const codice = `AT-${anno}-${String(n[0].n).padStart(4, '0')}`;
  await q`insert into interventi (codice, origine, nome_richiedente, email_richiedente, telefono_richiedente, azienda_richiedente, tipo, dispositivo, seriale, luogo, sede, descrizione, stato, storico, ore)
          values (${codice}, ${origine}, ${r.nome}, ${r.email}, ${r.tel}, ${r.azienda}, ${r.tipo}, ${r.disp}, ${r.seriale}, ${r.luogo}, ${r.sede}, ${r.descr}, 'Richiesto', ${JSON.stringify(ev)}::jsonb, '[]'::jsonb)`;
  return { ok: codice };
}

export async function listRichieste() {
  const q = sql(); if (!q) return mem.list;
  const r = await q`select * from interventi order by creato_il desc limit 500`;
  return r.map(fromRow);
}

export async function aggiornaRichiesta(codice, b, chi) {
  const all = await listRichieste(), x = all.find(r => r.codice === codice);
  if (!x) throw new Error('Richiesta non trovata');
  const y = { ...x, ev: [...x.ev], ore: [...x.ore] };
  if (b.stato && b.stato !== x.stato) { if (!STATI_AT.includes(b.stato)) throw new Error('Stato non valido'); y.stato = b.stato; y.ev.push([Date.now(), b.stato, txt(b.notaCli, 500) || `Stato aggiornato da ${chi}`]); }
  if (b.tec !== undefined) y.tec = txt(b.tec, 10);
  if (b.data !== undefined) y.data = /^\d{4}-\d{2}-\d{2}$/.test(b.data) ? b.data : '';
  if (b.notaCli !== undefined) y.notaCli = txt(b.notaCli, 500);
  if (b.noteInt !== undefined) y.noteInt = txt(b.noteInt, 1000);
  if (b.ore && Number(b.ore.ore) > 0) y.ore.push([Date.now(), txt(b.ore.tec, 10), Math.min(24, Math.round(Number(b.ore.ore) * 4) / 4), txt(b.ore.att, 200)]);
  const q = sql();
  if (!q) { Object.assign(x, y); return y; }
  await q`update interventi set stato = ${y.stato}, tecnico_id = ${y.tec || null}, data_pianificata = ${y.data || null}, nota_cliente = ${y.notaCli}, note_interne = ${y.noteInt},
          ore = ${JSON.stringify(y.ore)}::jsonb, storico = ${JSON.stringify(y.ev)}::jsonb, aggiornato_il = now() where codice = ${codice}`;
  return y;
}
