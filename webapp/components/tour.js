'use client';
/* Demo guidata: 17 passi che attraversano tutto il flusso, dal primo contatto alla fatturazione */
import { S, UI, commit, setS } from '@/lib/store';
import { seed, CL, ME } from '@/lib/core';
import { A, go, asUser, decidi, ocrValues, closeM } from './actions';

const P0 = () => S.preventivi[0];
const render = () => commit();

export const TOUR = [
  ['Il cliente chiama', 'R. Gialli (accoglienza) scrive il telefono: il CRM riconosce che Alfa Impianti Demo esiste già e apre la sua scheda, senza doppioni.', () => { setS(seed()); asUser('rg'); go('clienti', 'C1'); }],
  ['Il responsabile prepara il preventivo', 'M. Bianchi parte dal modello «Postazione ufficio CAD». Listino Aziende B e sconti concordati si applicano da soli.', () => { asUser('mb'); go('clienti', 'C1'); A.creaPv('C1', 'ufficio'); }],
  ['Ogni parte è dettagliata', "Workstation con tutti i componenti, monitor, installazione e, a parte, i canoni mensili. Metto l'8% sulla workstation e il 5% sui monitor.", () => { const p = P0(); p.righe[0].sc = 8; p.righe[1].sc = 5; render(); }],
  ["Lo sconto va all'amministratore", "Il 5% sui monitor è previsto dal listino concordato e passa. L'8% sulla workstation supera il 5% concordato: il preventivo va all'amministratore con il motivo.", () => A.pvInvia()],
  ["L'amministratore decide con un commento", 'N. Bartoli vede il motivo e approva. Il commento arriva al commerciale ed entra nello storico.', () => { asUser('nb'); go('preventivi', P0().id); decidi(P0(), 'Approvato', 'Cliente nuovo con 5 postazioni: va bene.'); render(); }],
  ['Il preventivo parte via email', 'M. Bianchi invia il PDF al cliente. Il cliente non entra nel gestionale: conferma per email, al telefono o firmando il PDF.', () => { asUser('mb'); go('preventivi', P0().id); A.pvMail(); A.portale(); }],
  ["L'accettazione viene registrata", "M. Bianchi registra chi ha accettato, come e quando. Nasce l'ordine del cliente, collegato al preventivo.", () => { A.accetta({ p: P0().id, via: 'Email di conferma del cliente', nome: CL('C1').ref[0][0], ok: true }); asUser('sc'); go('ordini', P0().ord); }],
  ['Il CRM trova i pezzi', 'S. Conti (logistica): prima il Centrale, poi gli altri negozi, poi il fornitore più rapido.', () => { asUser('sc'); go('ordini', P0().ord); A.proponi(); }],
  ['Trasferimenti con DDT scaricabile', 'Ogni trasferimento ha il suo documento di trasporto: si stampa, si salva in PDF o si scarica in XML.', () => { A.applica(); UI.tabM = 'tr'; go('magazzini'); A.vediDDT(S.trasf[0].ddt); }],
  ['Pezzo riservato: bloccato', "Un trasferimento tra negozi non chiede autorizzazioni, ma l'SSD riservato per un altro ordine non parte e il tecnico viene avvisato.", () => {
    UI.modal = null; let g = 0;
    while (S.trasf.some(t => t.stato !== 'Ricevuto' && t.righe.some(r => r.sped)) && g++ < 20) S.trasf.filter(t => t.stato !== 'Ricevuto' && t.righe.some(r => r.sped)).forEach(t => A.avanza(t.id));
    A.creaTr('Sede 2', 'Sede 3', 1, 'SSD-NV-1T');
  }],
  ['Arriva la merce: OCR e smistamento', 'G. Russo (magazzino) fa leggere il DDT del fornitore: quantità e seriali si compilano da soli e il CRM propone dove smistare i pezzi.', () => { asUser('gr'); UI.tabM = 'arr'; go('magazzini'); const p = S.po.find(x => x.stato !== 'Ricevuto'); if (p) A.ricevi(p.id, true); }],
  ['Il tecnico assembla', 'Merce smistata e riservata. L. Marini decide sul blocco, avvia l\'assemblaggio e registra i seriali.', () => {
    const m = UI.modal?.p?.pId; if (m) { const p = S.po.find(x => x.id === m); if (p && p.stato !== 'Ricevuto') A.confRic(p.id, ocrValues(p)); }
    S.po.forEach(p => { if (p.stato !== 'Ricevuto') { p.righe.forEach(r => { const q = r.qty - r.ric; r.ric = r.qty; S.stock[r.code].Centrale += q; S.riserve.push({ id: 'RS-x' + Math.random(), ord: p.comm, code: r.code, sede: 'Centrale', qty: q, tec: 'lm' }); }); p.stato = 'Ricevuto'; } });
    UI.modal = null; asUser('lm'); S.avvisi.filter(a => a.blocco && !a.chiuso).forEach(a => A.mantieni(a.id));
    const o = P0().ord; A.avvia(o); A.seriali(o); go('assemblaggio');
  }],
  ['Spedito con il corriere', 'Il magazzino genera etichetta e DDT e affida i colli a DHL. Il cliente riceve il link di tracciamento.', () => { asUser('gr'); go('ordini', P0().ord); A.doSped({ corr: 'DHL', k: '3', p: '68' }); }],
  ['Il corriere aggiorna da solo', 'Gli aggiornamenti arrivano via webhook o multicarrier. Con il tracking proattivo il cliente viene avvisato senza chiedere.', () => { A.webhook(S.sped[0].id); A.webhook(S.sped[0].id); }],
  ['«Dove si trova il mio ordine?»', "Il centralino AI riconosce l'ordine, verifica l'identità, legge il tracking e invia il link su WhatsApp.", () => { asUser('rg'); go('centralino'); A.chatDemo(); }],
  ['Trasmissione al commercialista', 'Il gestionale non fattura: A. Conti completa il codice SDI mancante e trasmette al commercialista il preventivo accettato, con file Excel (CSV) e PDF. Nella demo l\'invio è simulato.', () => { asUser('ac'); CL('C1').sdi = 'DEMO002'; A.trasmetti(S.docs.filter(d => d.stato === 'Da trasmettere').map(d => d.id)); go('fatturazione'); }],
  ['Il titolare sceglie dove gira il CRM', 'Cloud in Italia o server in azienda, con i costi a confronto. Ogni integrazione si accende e si spegne da qui.', () => { asUser('nb'); UI.tabS = 'inst'; go('impostazioni'); }],
];

/* il primo utente della demo resta quello reale: alla fine si torna a lui */
A.tour = () => { UI.tourUser = UI.tourUser || UI.me; UI.modal = null; UI.tourI = 0; TOUR[0][2](); render(); };
A.tourNext = () => { if (TOUR[UI.tourI + 1]?.[0] !== 'Il tecnico assembla') UI.modal = null; UI.tourI++; TOUR[UI.tourI][2](); render(); };
A.tourEsci = () => { UI.tourI = -1; if (UI.tourUser) { UI.me = UI.tourUser; UI.tourUser = null; } UI.view = 'dash'; UI.sel = null; render(); };

export function Tour() {
  if (UI.tourI < 0 || !UI.me) return null;
  const x = TOUR[UI.tourI], last = UI.tourI >= TOUR.length - 1;
  return (
    <div id="tour" role="dialog" aria-label="Demo guidata" style={{ display: 'block' }}>
      <div className="pg"><b style={{ width: (UI.tourI + 1) / TOUR.length * 100 + '%' }} /></div>
      <div className="tn">Passo {UI.tourI + 1} di {TOUR.length}{' · ' + ME().n}</div>
      <h3>{x[0]}</h3><p>{x[1]}</p>
      <div className="row"><button type="button" className="btn sm" onClick={A.tourEsci}>Esci</button><span className="sp" />
        {!last ? <button type="button" className="btn pri" id="tour-next" onClick={A.tourNext}>Avanti →</button> : <button type="button" className="btn ok" onClick={A.tourEsci}>Fine ✓</button>}</div>
    </div>
  );
}
