/* Dati di base, regole di business e calcoli del Gestionale Bitrova Demo S.r.l.
   (portati da index-8.html senza cambiare il comportamento). */
import { S, UI } from './store';
import { USERS, ROLES } from './users';
export { USERS, ROLES };

/* ---------- utilità ---------- */
export const pad = (n, l = 3) => String(n).padStart(l, '0');
export const eur = n => '€ ' + (Math.round(n * 100) / 100).toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const eur0 = n => eur(n).replace(',00', '');
export const clk = () => new Date(S.clock);
/* orologio della demo: ogni operazione fa avanzare il tempo di 7 minuti */
export const now = () => { const d = new Date(new Date(S.clock).getTime() + 7 * 60000); S.clock = d.toISOString(); return d.toISOString(); };
export const fmt = d => { d = new Date(d); return pad(d.getDate(), 2) + '/' + pad(d.getMonth() + 1, 2) + ' ' + pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2); };
export const day = d => { d = new Date(d); return pad(d.getDate(), 2) + '/' + pad(d.getMonth() + 1, 2) + '/' + d.getFullYear(); };
export const iso = d => { d = new Date(d); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); };
export const hhmm = d => { d = new Date(d); return pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2); };
export const addD = (d, n) => new Date(new Date(d).getTime() + n * 864e5).toISOString();
export const IVA = 0.22;
export const rid = () => Math.random().toString(36).slice(2, 6);

/* ---------- costanti ---------- */
export const SEDI = ['Centrale', 'Sede 1', 'Sede 2', 'Sede 3'];
export const SEDE_IND = { 'Centrale': 'Via Esempio 10, Firenze (indirizzo demo)', 'Sede 1': 'Via Esempio 11, Pistoia (indirizzo demo)', 'Sede 2': 'Via Esempio 12, Prato (indirizzo demo)', 'Sede 3': 'Via Esempio 13, Campi Bisenzio (indirizzo demo)' };
export const LISTINI = ['Privati', 'Aziende A', 'Aziende B'];
export const NAV = [
  ['dash', 'Panoramica', '*'], ['clienti', 'Clienti', 'admin comm acc amm'], ['richieste', 'Richieste', 'admin comm acc amm'], ['trattative', 'Trattative', 'admin comm'], ['calendario', 'Calendario', 'admin comm acc tec log mag'],
  ['preventivi', 'Preventivi', 'admin comm acc amm'], ['catalogo', 'Catalogo', 'admin comm acc log tec mag'],
  ['§', 'Ordine e magazzino'], ['ordini', 'Ordini clienti', 'admin comm amm log tec'], ['magazzini', 'Magazzini', 'admin log tec acc mag'], ['spedizioni', 'Spedizioni e tracking', 'admin comm acc amm log mag'], ['fornitori', 'Fornitori e telefonate', 'admin log tec'], ['assemblaggio', 'Assemblaggio', 'admin tec log'], ['interventi', 'Interventi e assistenza', 'admin tec acc comm log'],
  ['§', 'Centralino e automazioni'], ['centralino', 'Centralino AI', 'admin comm acc log'], ['integrazioni', 'Integrazioni', 'admin'],
  ['§', 'Amministrazione'], ['fatturazione', 'Commercialista', 'admin amm'], ['lavoro', 'Lavora con noi', 'admin amm'], ['impostazioni', 'Impostazioni', 'admin'], ['registro', 'Registro', 'admin']];
export const CORRIERI = ['DHL', 'UPS', 'FedEx', 'GLS', 'DPD', 'PostNL', 'BRT', 'SDA', 'TNT'];
export const MODI = ['Manuale', 'URL', 'API', 'Webhook', 'Multicarrier'];
export const MULTI = ['AfterShip', '17TRACK', 'Sendcloud', 'Shippo', 'EasyPost'];
export const SST = ['Ordine ricevuto', 'Pagamento confermato', 'In preparazione', 'Etichetta generata', 'Affidato al corriere', 'In transito', 'In consegna', 'Consegnato'];
export const SEXC = ['Ritardo', 'Destinatario assente', 'Problema doganale', 'Spedizione smarrita', 'Reso al mittente', 'Indirizzo errato'];
export const FASI = [['contatto', 'Primo contatto'], ['valutazione', 'Valutazione'], ['preventivo', 'Preventivo'], ['attesa', 'Attesa risposta'], ['vinta', 'Vinta'], ['persa', 'Persa']];
export const OSTEP = ['Confermato', 'In approvvigionamento', 'In assemblaggio', 'Pronto', 'Spedito', 'Consegnato'];
export const NB = { nome: 'Bitrova Demo S.r.l.', ind: 'Via Esempio 10, Firenze (indirizzo demo)', piva: '00000000091' };
export const TIPI_ART = { config: 'Configurazione', componente: 'Componente', finito: 'Prodotto', servizio: 'Servizio', canone: 'Canone', noleggio: 'Noleggio' };

/* ---------- dati di esempio ---------- */
export function seed() {
  const C = {};
  const items = [
    { c: 'CPU-I7-14', n: 'Processore Intel Core i7 14ª gen', t: 'componente', costo: 310, p: [389, 379, 379] },
    { c: 'RAM-32-D5', n: 'Memoria DDR5 32 GB', t: 'componente', costo: 95, p: [129, 125, 125] },
    { c: 'SSD-NV-1T', n: 'SSD NVMe 1 TB', t: 'componente', costo: 68, p: [99, 95, 95] },
    { c: 'GPU-4060', n: 'Scheda video RTX 4060 8 GB', t: 'componente', costo: 289, p: [369, 359, 359] },
    { c: 'PSU-650', n: 'Alimentatore 650 W', t: 'componente', costo: 55, p: [79, 75, 75] },
    { c: 'CASE-MT', n: 'Case midi tower', t: 'componente', costo: 45, p: [69, 65, 65] },
    { c: 'LIC-W11', n: 'Licenza Windows 11 Pro', t: 'componente', costo: 110, p: [145, 140, 140] },
    { c: 'PC-WS-140', n: 'Workstation BD Pro 14', t: 'config', costo: 0, p: [1390, 1290, 1320], bom: [['CPU-I7-14', 1], ['RAM-32-D5', 2], ['SSD-NV-1T', 1], ['GPU-4060', 1], ['PSU-650', 1], ['CASE-MT', 1], ['LIC-W11', 1]], img: 'pc' },
    { c: 'MON-27Q', n: 'Monitor 27" QHD', t: 'finito', costo: 175, p: [259, 245, 239], img: 'mon' },
    { c: 'SRV-INST', n: 'Installazione e configurazione in sede', t: 'servizio', costo: 200, p: [450, 450, 450] },
    { c: 'NOL-MFA3', n: 'Multifunzione A3 a noleggio · 36 mesi', t: 'noleggio', costo: 52, p: [89, 89, 89], durata: 36, img: 'prn' },
    { c: 'GEST-TEAM', n: 'Gestionale Team in cloud · per utente', t: 'canone', costo: 9, p: [13, 13, 13], durata: 12 },
    { c: 'M365-BS', n: 'Microsoft 365 Business Standard · per utente', t: 'canone', costo: 9.4, p: [11.7, 11.7, 11.7], durata: 12 }];
  items.forEach(i => { C[i.c] = i; });
  const st = {}; const set = (c, s, q) => { st[c] = st[c] || {}; st[c][s] = q; };
  Object.keys(C).forEach(c => SEDI.forEach(s => set(c, s, 0)));
  [['CPU-I7-14', 'Centrale', 5], ['CPU-I7-14', 'Sede 3', 2], ['RAM-32-D5', 'Centrale', 6], ['RAM-32-D5', 'Sede 1', 4], ['SSD-NV-1T', 'Centrale', 2], ['SSD-NV-1T', 'Sede 1', 2], ['SSD-NV-1T', 'Sede 2', 1],
    ['GPU-4060', 'Centrale', 3], ['GPU-4060', 'Sede 1', 1], ['GPU-4060', 'Sede 2', 1], ['PSU-650', 'Centrale', 5], ['CASE-MT', 'Sede 2', 5], ['LIC-W11', 'Centrale', 10], ['MON-27Q', 'Centrale', 4], ['MON-27Q', 'Sede 3', 6]].forEach(a => set(...a));
  const cons = (tipo, stato, mod, q, chi) => ({ tipo, stato, mod, q, chi });
  return {
    ver: 1, clock: new Date(2026, 10, 20, 9, 30).toISOString(),
    seq: { R: 118, PV: 41, OC: 400, TR: 86, PO: 230, DT: 86, TEL: 12, DOC: 20, AS: 44, SN: 40, SP: 32, CL: 125 },
    catalog: C, stock: st,
    sicurezza: { tentativi: 4, blocco: 15, sessione: 20 },
    campi: { piva: false, ind: false, cf: false, sdipec: false, ref: false }, campiExtra: [],
    scontiListino: { 'Privati': {}, 'Aziende A': { 'MON-27Q': 3, 'PC-WS-140': 3 }, 'Aziende B': { 'MON-27Q': 5, 'PC-WS-140': 5 } },
    riserve: [{ id: 'RS-1', ord: 'OC-399', code: 'SSD-NV-1T', sede: 'Sede 2', qty: 1, tec: 'lm' }],
    clienti: [
      { id: 'C1', cod: 'CL-00121', tipo: 'Azienda', nome: 'Alfa Impianti Demo Srl', piva: '00000000018', cf: '00000000018', tel: '000 000 0001', email: 'info.alfaimpianti@esempio.it', sdi: '', pec: '', listino: 'Aziende B', resp: 'mb', canale: 'Telefono', ind: 'Via Esempio 1, 00000 Città Demo',
        ref: [['Mario Esempio', 'Titolare', '000 000 0001', 'mario.esempio@esempio.it'], ['Anna Prova', 'Acquisti', '000 000 0002', 'anna.prova@esempio.it']],
        cons: [cons('Servizio e preventivi', 'Concesso', 'Informativa inviata', '2026-11-06T11:40', 'R. Gialli'), cons('Comunicazioni commerciali email', 'Concesso', 'Firma su preventivo', '2026-11-12T10:00', 'M. Bianchi'), cons('Messaggi WhatsApp', 'Concesso', 'Conferma scritta', '2026-11-12T10:05', 'M. Bianchi'), cons('Newsletter', 'Negato', '—', '2026-11-12T10:05', 'M. Bianchi')],
        com: [['2026-11-06T11:40', 'Telefono', 'Richiesta: 5 PC per ufficio tecnico', 'R. Gialli'], ['2026-11-10T15:00', 'Calendario', 'Appuntamento in sede', 'M. Bianchi'], ['2026-11-11T17:10', 'WhatsApp', '«Perfetto, ci vediamo lunedì»', 'M. Bianchi']],
        st: [['2026-11-06T11:40', 'Richiesta registrata da telefono', 'R. Gialli'], ['2026-11-10T15:00', 'Appuntamento in sede', 'M. Bianchi']] },
      { id: 'C2', cod: 'CL-00122', tipo: 'Azienda', nome: 'Studio Legale Demo', piva: '00000000026', cf: '00000000026', tel: '000 000 0003', email: 'segreteria.studiodemo@esempio.it', sdi: 'DEMO001', pec: '', listino: 'Aziende A', resp: 'lv', canale: 'Email', ind: 'Via Esempio 2, 00000 Città Demo', ref: [['Paolo Fittizio', 'Titolare', '000 000 0003', 'paolo.fittizio@esempio.it']], cons: [cons('Servizio e preventivi', 'Concesso', 'Email', '2026-10-02T09:00', 'L. Verdi')], com: [], st: [] },
      { id: 'C3', cod: 'CL-00123', tipo: 'Privato', nome: 'Giulia Campione', piva: '', cf: 'DMOGLC00A41Z000X', tel: '000 000 0004', email: 'giulia.campione@esempio.it', sdi: '0000000', pec: '', listino: 'Privati', resp: 'rg', canale: 'Sito web', ind: 'Via Esempio 3, 00000 Città Demo', ref: [], cons: [cons('Servizio e preventivi', 'Concesso', 'Modulo web', '2026-11-15T20:14', 'Sito web'), cons('Messaggi WhatsApp', 'Concesso', 'Modulo web', '2026-11-15T20:14', 'Sito web')], com: [], st: [] },
      { id: 'C4', cod: 'CL-00124', tipo: 'Azienda', nome: 'Hotel Demo Srl', piva: '00000000034', cf: '00000000034', tel: '000 000 0005', email: 'direzione.hoteldemo@esempio.it', sdi: 'DEMO002', pec: '', listino: 'Aziende B', resp: 'lv', canale: 'Telefono', ind: 'Via Esempio 4, 00000 Città Demo', ref: [], cons: [], com: [], st: [] },
      { id: 'C5', cod: 'CL-00125', tipo: 'Azienda', nome: 'Farmacia Demo Snc', piva: '', cf: '', tel: '000 000 0006', email: 'info.farmaciademo@esempio.it', sdi: '', pec: '', listino: 'Aziende B', resp: 'mb', canale: 'Telefono', ind: '', ref: [], cons: [cons('Messaggi WhatsApp', 'Concesso', 'Conferma scritta', '2026-10-20T12:00', 'M. Bianchi')], com: [], st: [] }],
    richieste: [
      { id: 'R-2026-118', cli: 'C1', titolo: 'Sostituzione 5 PC ufficio tecnico', canale: 'Telefono', stato: 'In valutazione', resp: 'mb', prio: 'Urgente', descr: '5 postazioni CAD, 2 monitor ciascuna, installazione in sede, stampante A3 e gestionale per 5 utenti.' },
      { id: 'R-2026-117', cli: 'C3', titolo: 'Portatile per università', canale: 'Sito web', stato: 'Assegnata', resp: 'rg', descr: 'Portatile leggero, budget circa 800 €.' }],
    trattative: [
      { id: 'T1', cli: 'C4', titolo: 'Wi-Fi + 3 PC reception', fase: 'contatto', val: 4800, resp: 'lv', prob: 30, next: 'Richiamare il direttore', quando: '2026-11-20' },
      { id: 'T2', cli: 'C2', titolo: 'Licenze Microsoft 365', fase: 'attesa', val: 1140, resp: 'lv', prob: 70, next: 'Sollecito risposta', quando: '2026-11-25' },
      { id: 'T3', cli: 'C5', titolo: 'Server + backup', fase: 'valutazione', val: 3100, resp: 'mb', ferma: true, prob: 40, next: 'Presentazione proposta', quando: '2026-11-24' }],
    preventivi: [], ordini: [{ id: 'OC-399', cli: 'C4', stato: 'In assemblaggio', righe: [], note: 'Commessa di esempio già in lavorazione', tec: 'lm' }],
    trasf: [], po: [], ddt: [], calls: [
      { id: 'TEL-011', q: '2026-11-18T16:10', forn: 'Beta Informatica', chi: 'sc', reg: 'sc', comm: 'OC-399', esito: 'Disponibilità confermata per 1 SSD', orig: 'Manuale' }],
    docs: [], avvisi: [], log: [], inv: [], syncLog: null,
    fornitori: [{ n: 'Alfa Distribuzione', gg: 3, k: 1 }, { n: 'Beta Informatica', gg: 2, k: 1.03 }, { n: 'Gamma Components', gg: 5, k: 0.97 }],
    regole: { margine: 15, promemoria: 4, vice: 'lv' },
    stampanti: [
      { n: 'Multifunzione A3 Ufficio', conn: 'AirPrint · Wi-Fi', sede: 'Centrale', prop: 'Leasing', gest: 'Alfa Leasing S.r.l.', contr: 'LS-2024-118', scad: '2027-06-30', canone: 79, on: true },
      { n: 'Laser B/N Sede 2', conn: 'Rete · 192.168.1.40', sede: 'Sede 2', prop: 'Noleggio', gest: 'Beta Office Service', contr: 'N-0932', scad: '2027-01-15', canone: 39, on: true },
      { n: 'Etichette DDT', conn: 'Bluetooth', sede: 'Sede 1', prop: 'Di proprietà', gest: '', contr: '', scad: '', canone: 0, on: true }],
    dispClienti: [{ cli: 'Studio Legale Demo', disp: '3 portatili in leasing', gest: 'Alfa Leasing S.r.l.', scad: '2027-03-31', canone: 120 }],
    stampe: [],
    sped: [
      { id: 'SP-2026-030', cli: 'C2', ord: 'OC-397', corr: 'BRT', track: '058012345678', dSped: '2026-11-14', dPrev: '2026-11-17', stato: 'Consegnato', upd: '2026-11-17T11:20', orig: 'API', note: '', ev: [['2026-11-14T15:00', 'Affidato al corriere', 'Manuale'], ['2026-11-15T07:40', 'In transito', 'API'], ['2026-11-17T08:10', 'In consegna', 'API'], ['2026-11-17T11:20', 'Consegnato', 'API']] },
      { id: 'SP-2026-031', cli: 'C3', ord: 'OC-398', corr: 'DHL', track: 'JD0146000062812345', dSped: '2026-11-18', dPrev: '2026-11-21', stato: 'In transito', upd: '2026-11-19T22:15', orig: 'Webhook', note: '', ev: [['2026-11-18T16:30', 'Etichetta generata', 'Manuale'], ['2026-11-18T18:05', 'Affidato al corriere', 'Webhook'], ['2026-11-19T22:15', 'In transito', 'Webhook']] },
      { id: 'SP-2026-032', cli: 'C5', ord: 'OC-396', corr: 'GLS', track: 'GLS71HT4421', dSped: '2026-11-17', dPrev: '2026-11-19', stato: 'Destinatario assente', upd: '2026-11-19T12:40', orig: 'Multicarrier', note: 'Il corriere ripassa domani mattina', ev: [['2026-11-17T17:00', 'Affidato al corriere', 'Manuale'], ['2026-11-18T06:30', 'In transito', 'Multicarrier'], ['2026-11-19T12:40', 'Destinatario assente', 'Multicarrier']] }],
    corrieri: Object.fromEntries(CORRIERI.map(c => [c, { on: ['DHL', 'BRT', 'GLS', 'SDA', 'UPS'].includes(c), modo: { DHL: 'Webhook', UPS: 'API', FedEx: 'API', GLS: 'Multicarrier', DPD: 'Multicarrier', PostNL: 'URL', BRT: 'API', SDA: 'Manuale', TNT: 'URL' }[c] }])),
    commercialista: { nome: 'Studio commercialista (DEMO)', email: 'commercialista.demo@esempio.it', pec: 'commercialista.demo@pec.esempio.it', canale: 'email' },
    multi: 'Sendcloud', proattivo: true,
    moduli: { voice: true, admin: true, gateway: true, webhook: true, carrier: true, tracking: true, order: true, customer: true, notif: true, kb: true, handover: true, analytics: true, audit: true,
      email: true, wa: true, gcal: true, ocr: true, aivoce: true, erp: false, edi: false, voip: true },
    priorita: ['Correzione manuale', 'Webhook del corriere', 'API del corriere', 'Importazione file'],
    install: { scelta: 'cloud', stato: 'Da avviare', passi: 0 },
    appunt: [{ q: '2026-11-20T11:00', titolo: 'Sopralluogo ufficio tecnico', cli: 'C1', chi: 'mb', tipo: 'Appuntamento' }, { q: '2026-11-20T16:30', titolo: 'Richiamare per Wi-Fi', cli: 'C4', chi: 'lv', tipo: 'Richiamo' }, { q: '2026-11-21T09:30', titolo: 'Consegna portatile', cli: 'C3', chi: 'rg', tipo: 'Consegna' }, { q: '2026-11-23T14:00', titolo: 'Installazione Microsoft 365', cli: 'C2', chi: 'lm', tipo: 'Installazione' }, { q: '2026-11-24T10:00', titolo: 'Presentazione server e backup', cli: 'C5', chi: 'mb', tipo: 'Appuntamento' }],
  };
}

/* ---------- accessori ---------- */
export const U = id => USERS.find(u => u.id === id) || { n: id || '—', r: '' };
export const ME = () => U(UI.me);
export const R = () => ME().r;
export const CL = id => S.clienti.find(c => c.id === id) || { nome: '—', ref: [], cons: [], com: [], st: [], email: '', tel: '', cod: '' };
export const IT = c => S.catalog[c] || { c, n: c, t: 'componente', costo: 0, p: [0, 0, 0] };
export const can = v => { const e = NAV.find(x => x[0] === v); return !!e && (e[2] === '*' || e[2].split(' ').includes(R())); };
export const log = t => { S.log.unshift({ q: now(), u: ME().n, t }); };
export const notify = (to, t, go) => { S.avvisi.unshift({ id: Math.random().toString(36).slice(2), to, t, go, q: now(), letto: false }); };
export const nextId = (k, pre, l = 3) => { S.seq[k]++; return pre + pad(S.seq[k], l); };
export const stTag = s => ({ 'Bozza': 'gry', 'In approvazione': 'amb', 'Approvato': 'blu', 'Inviato': 'vio', 'Accettato': 'grn', 'Rifiutato': 'red', 'Confermato': 'blu', 'In approvvigionamento': 'amb', 'In assemblaggio': 'vio', 'Pronto': 'grn', 'Spedito': 'grn', 'Consegnato': 'grn', 'Bolla creata': 'blu', 'Ritirato': 'vio', 'In transito': 'amb', 'Ricevuto': 'grn', 'Da trasmettere': 'amb', 'Trasmesso': 'blu', 'Dati incompleti': 'red', 'Registrato': 'grn', 'Da correggere': 'red', 'Ordinato': 'blu', 'Ricevuto in parte': 'amb', 'Attivo': 'grn', 'Da completare': 'amb', 'Da validare': 'vio', 'Disattivato': 'gry', 'In consegna': 'blu', 'Affidato al corriere': 'blu', 'Etichetta generata': 'gry', 'In preparazione': 'gry', 'Ordine ricevuto': 'gry', 'Pagamento confermato': 'gry' }[s] || (SEXC.includes(s) ? 'red' : 'gry'));
export const price = (code, lst) => IT(code).p[LISTINI.indexOf(lst)] || 0;
export const unitCost = code => { const i = IT(code); return i.bom ? i.bom.reduce((a, [c, q]) => a + IT(c).costo * q, 0) : i.costo; };
export const recurring = code => ['canone', 'noleggio'].includes(IT(code).t);
export function totals(q) {
  let one = 0, mon = 0, cost = 0, lordo = 0;
  q.righe.forEach(r => { const pu = price(r.code, q.listino), net = pu * r.qty * (1 - r.sc / 100); if (recurring(r.code)) mon += net; else { one += net; lordo += pu * r.qty; cost += unitCost(r.code) * r.qty; } });
  return { one, mon, iva: one * IVA, tot: one * (1 + IVA), cost, marg: one ? ((one - cost) / one * 100) : 0, lordo };
}
export const libero = (code, sede) => (S.stock[code]?.[sede] || 0) - S.riserve.filter(r => r.code === code && r.sede === sede).reduce((a, r) => a + r.qty, 0);
export const riservato = (code, sede, ord) => S.riserve.filter(r => r.code === code && r.sede === sede && (!ord || r.ord === ord)).reduce((a, r) => a + r.qty, 0);
export const transito = (code, sede) => S.trasf.filter(t => t.a === sede && t.stato !== 'Ricevuto').reduce((a, t) => a + t.righe.filter(r => r.code === code).reduce((b, r) => b + r.sped, 0), 0);

/* ---------- validazioni ---------- */
export const pivaOk = s => { s = String(s || '').replace(/\s/g, ''); if (!/^\d{11}$/.test(s)) return false; let x = 0, y = 0; for (let i = 0; i < 10; i += 2) x += +s[i]; for (let i = 1; i < 10; i += 2) { const d = +s[i] * 2; y += d > 9 ? d - 9 : d; } return (10 - (x + y) % 10) % 10 === +s[10]; };
export const sdiOk = s => /^[A-Z0-9]{7}$/.test(String(s || '').toUpperCase());
export const mailOk = s => /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(String(s || ''));
export const cfOk = s => /^[A-Z]{6}\d{2}[A-Z]\d{2}[A-Z]\d{3}[A-Z]$/i.test(String(s || '')) || /^\d{11}$/.test(String(s || ''));
export function compl(c) { const f = [c.nome, c.tel, c.email, c.ind, c.tipo === 'Azienda' ? c.piva : 'ok', c.sdi || c.pec]; return Math.round(f.filter(Boolean).length / f.length * 100); }
export const statoCli = c => c.disatt ? 'Disattivato' : c.daValidare ? 'Da validare' : (compl(c) === 100 ? 'Attivo' : 'Da completare');
export const consenso = (c, tipo) => { const L = (c.cons || []).filter(x => x.tipo === tipo); return L.length ? L[L.length - 1].stato === 'Concesso' : false; };
export const norm = s => String(s || '').toLowerCase().replace(/[\s.\-+()]/g, '').replace(/^0039/, '');

/* ---------- regole del preventivo: ogni sconto va all'amministratore, salvo listini di scontistica concordati ---------- */
export function motivi(q) {
  const t = totals(q), m = [], L = S.scontiListino[q.listino] || {};
  q.righe.forEach(r => { if (r.sc > 0 && !recurring(r.code)) { const ok = L[r.code] || 0; if (r.sc > ok) m.push(ok ? `Sconto ${r.sc}% su ${IT(r.code).n}: il listino ${q.listino} ne prevede al massimo ${ok}%` : `Sconto ${r.sc}% su ${IT(r.code).n}: non previsto dal listino ${q.listino}`); } });
  if (t.one && t.marg < S.regole.margine) m.push(`Margine ${t.marg.toFixed(1)}%: sotto il minimo del ${S.regole.margine}%`);
  return m;
}

/* ---------- fabbisogno dell'ordine ---------- */
export function bisogno(o) { const need = {}; o.righe.forEach(r => { const i = IT(r.code); if (i.bom) i.bom.forEach(([c, q]) => (need[c] = (need[c] || 0) + q * r.qty)); else if (['componente', 'finito'].includes(i.t)) need[r.code] = (need[r.code] || 0) + r.qty; }); return need; }
export function fabbisogno(o) {
  const need = bisogno(o);
  return Object.entries(need).map(([code, q]) => {
    const ris = riservato(code, 'Centrale', o.id);
    const tr = S.trasf.filter(t => t.comm === o.id && t.stato !== 'Ricevuto').reduce((a, t) => a + t.righe.filter(r => r.code === code).reduce((b, r) => b + r.sped, 0), 0);
    const ord = S.po.filter(p => p.comm === o.id).reduce((a, p) => a + p.righe.filter(r => r.code === code).reduce((b, r) => b + r.qty - r.ric, 0), 0);
    return { code, q, ris, tr, ord, manca: Math.max(0, q - ris - tr - ord) };
  });
}
export const pronto = o => { const f = fabbisogno(o); return f.length > 0 && f.every(x => x.ris >= x.q); };
export function piano(o) {
  const out = [];
  fabbisogno(o).forEach(x => {
    let m = x.manca; if (!m) return;
    const fc = Math.min(m, libero(x.code, 'Centrale')); if (fc > 0) { out.push({ k: 'ris', code: x.code, qty: fc }); m -= fc; }
    SEDI.slice(1).forEach(s => { if (m <= 0) return; const l = libero(x.code, s), q = Math.min(m, l); if (q > 0) { out.push({ k: 'tr', code: x.code, qty: q, da: s }); m -= q; } });
    if (m > 0) { const f = [...S.fornitori].sort((a, b) => a.gg - b.gg)[0]; out.push({ k: 'po', code: x.code, qty: m, forn: f.n, gg: f.gg }); }
  });
  return out;
}
export function checks(d) { const c = CL(d.cli); return [['Codice SDI o PEC del cliente', !!(c.sdi || c.pec)], ['Partita IVA o codice fiscale valido', c.tipo === 'Privato' ? !!c.cf : pivaOk(c.piva)], ['Aliquota IVA su ogni riga', true], ['Collegato al preventivo accettato', true]]; }
export function sugg() {
  const o = S.ordini.find(x => x.id !== 'OC-399' && fabbisogno(x).some(f => f.manca || f.ord)); if (!o) return 'nessun pezzo mancante: nessuna chiamata urgente.';
  const f = fabbisogno(o).find(x => x.manca || x.ord), fast = [...S.fornitori].sort((a, b) => a.gg - b.gg)[0], cheap = [...S.fornitori].sort((a, b) => a.k - b.k)[0];
  return `per ${o.id} servono ancora ${f.manca || f.ord} × ${IT(f.code).n}. Più rapido: ${fast.n} (${fast.gg} giorni). Più economico: ${cheap.n}. Decidi tu.`;
}
export const trackLink = s => `https://tracking.esempio.it/${s.track}`;
export const serFake = (code, n) => Array.from({ length: n }, (_, k) => code.split('-')[0] + '-' + (4400 + S.seq.SN * 7 + k)).join(', ');
export const quando = d => { const g = Math.round((new Date(iso(d)) - new Date(iso(clk()))) / 864e5); return g === 0 ? 'oggi' : g === 1 ? 'domani' : 'il ' + day(d); };
export const frase = s => ({ 'Affidato al corriere': 'è stato affidato al corriere', 'In transito': 'attualmente è in transito', 'In consegna': 'è in consegna oggi', 'Consegnato': 'risulta consegnato' }[s.stato] || (SEXC.includes(s.stato) ? `c'è un'anomalia: «${s.stato.toLowerCase()}»${s.note ? ' (' + s.note.toLowerCase() + ')' : ''}` : 'è in preparazione nel nostro magazzino'));
export const prossimo = s => SEXC.includes(s.stato) ? 'In consegna' : SST[Math.min(SST.length - 1, SST.indexOf(s.stato) + 1)];

/* ---------- integrazioni, costi, tracking ---------- */
export const MODS = [['voice', 'AI Voice Agent', 'Risposta telefonica intelligente'], ['admin', 'Admin Dashboard', 'Inserimento e modifica manuale'], ['gateway', 'API Gateway', 'Collegamento con servizi esterni'], ['webhook', 'Webhook Manager', 'Aggiornamenti automatici'], ['carrier', 'Carrier Manager', 'Gestione dei corrieri'], ['tracking', 'Tracking Manager', 'Monitoraggio delle spedizioni'], ['order', 'Order Manager', 'Gestione degli ordini'], ['customer', 'Customer Manager', 'Anagrafica clienti'], ['notif', 'Notification Manager', 'WhatsApp, SMS ed email'], ['kb', 'Knowledge Base', 'Informazioni e risposte aziendali'], ['handover', 'Human Handover', 'Trasferimento a operatore umano'], ['analytics', 'Analytics', 'Statistiche e report'], ['audit', 'Security & Audit', 'Permessi, privacy GDPR e storico modifiche']];
export const TRK = [['Tracking manuale', "L'operatore inserisce il numero e lo stato della spedizione."], ['Tracking tramite URL', 'Inserimento del link di tracciamento del corriere.'], ['Tracking API diretto', 'Interrogazione del sistema del corriere.'], ['Tracking Webhook', 'Il corriere invia automaticamente gli aggiornamenti.'], ['Tracking multicarrier', "Un'unica integrazione per diversi corrieri."], ['Tracking automatico AI', "L'AI identifica l'ordine e comunica lo stato al cliente autorizzato."], ['Tracking proattivo', 'Il sistema avvisa il cliente senza aspettare una sua richiesta.']];
export const COSTI = [
  { k: 'cloud', t: 'Cloud (consigliato)', sub: 'Server virtuale in Italia, aggiornamenti e backup gestiti', righe: [['Aruba Cloud VPS H.4-8 · 4 vCPU, 8 GB, 80 GB', '€ 10,49 / mese + IVA'], ['Alternativa: OVHcloud Milano VPS-2 · 4 vCore, 8 GB', '€ 7,21 / mese + IVA'], ['Database gestito (opzionale): Amazon Lightsail', 'da $ 15 / mese']], tot: "da circa € 87 a € 126 l'anno + IVA per il server; il database gestito è un costo in più", note: "Prezzi di listino rilevati a novembre-dicembre 2026, senza promozioni: da riverificare al momento dell'ordine." },
  { k: 'server', t: 'Server aziendale (in sede)', sub: 'Il CRM gira su un server di Bitrova Demo S.r.l.; installazione a cura nostra', righe: [['Server tower Dell PowerEdge T160 (configurazione base)', 'da € 1.044 una tantum + IVA'], ['Backup esterno, gruppo di continuità, rete', 'da preventivare'], ['Manutenzione e aggiornamenti', 'da preventivare']], tot: 'investimento iniziale, poi costi di gestione interni', note: "I dati restano in azienda; servono backup fuori sede e qualcuno che curi aggiornamenti e sicurezza." }];
