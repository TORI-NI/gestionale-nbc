/* Lettura e scrittura dei dati aziendali sul database Neon.
   Ogni sezione dell'app ha la sua tabella (clienti, preventivi, ordini, spedizioni, DDT…): una riga per record,
   con il record completo in "dati" (jsonb). Le giacenze sono una tabella vera (articolo, sede, quantità).
   Le impostazioni singole (listini di sconto, sicurezza, moduli attivi…) stanno nella tabella "impostazioni". */
import { sql } from './db';

/* chiave nello stato dell'app → tabella sul database */
export const LISTE = {
  clienti: 'clienti', richieste: 'richieste', trattative: 'trattative', preventivi: 'preventivi', ordini: 'ordini',
  trasf: 'trasferimenti', po: 'ordini_fornitori', ddt: 'ddt', calls: 'telefonate', docs: 'documenti_fatturazione',
  avvisi: 'avvisi', log: 'registro_modifiche', inv: 'rettifiche_inventario', fornitori: 'fornitori', stampanti: 'stampanti',
  dispClienti: 'dispositivi_clienti', stampe: 'stampe', sped: 'spedizioni', appunt: 'appuntamenti', riserve: 'riserve',
};
export const IMPOSTAZIONI = ['ver', 'clock', 'seq', 'sicurezza', 'campi', 'campiExtra', 'scontiListino', 'regole', 'corrieri', 'multi', 'proattivo', 'moduli', 'priorita', 'install', 'syncLog', 'commercialista'];

const idOf = (k, x) => x.id || x.num || x.n || x.cli || null;

export async function loadState() {
  const q = sql();
  const tabs = Object.entries(LISTE);
  const res = await q.transaction([
    q`select ver from stato_versione where id = 1`,
    q`select chiave, valore from impostazioni`,
    q`select id, dati from articoli order by ordine`,
    q`select articolo, sede, quantita from giacenze`,
    ...tabs.map(([, t]) => q.query(`select dati from ${t} order by pos`)),
  ]);
  const ver = res[0][0]?.ver || 0;
  const imp = res[1];
  if (!imp.length && !res[2].length) return { ver, data: null }; // database appena creato: vuoto
  const data = {};
  imp.forEach(r => { data[r.chiave] = r.valore; });
  data.catalog = Object.fromEntries(res[2].map(r => [r.id, r.dati]));
  data.stock = {};
  res[3].forEach(r => { (data.stock[r.articolo] = data.stock[r.articolo] || {})[r.sede] = r.quantita; });
  tabs.forEach(([k], i) => { data[k] = res[4 + i].map(r => r.dati); });
  return { ver, data };
}

export async function saveState(ver, data) {
  const q = sql();
  /* controllo di versione: se un collega ha salvato nel frattempo, rimando i dati aggiornati */
  const up = await q`update stato_versione set ver = ver + 1, aggiornato = now() where id = 1 and ver = ${ver || 0} returning ver`;
  if (!up.length) { const cur = await loadState(); return { conflict: true, ...cur }; }
  const old = (await loadState()).data || {};
  const ops = [];
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  for (const k of IMPOSTAZIONI) {
    if (!same(old[k], data[k])) ops.push(q`insert into impostazioni (chiave, valore) values (${k}, ${JSON.stringify(data[k] ?? null)}::jsonb) on conflict (chiave) do update set valore = excluded.valore, aggiornato = now()`);
  }
  if (!same(old.catalog, data.catalog)) {
    ops.push(q`delete from articoli`);
    Object.values(data.catalog || {}).forEach((a, i) => ops.push(q`insert into articoli (id, ordine, tipo, descrizione, dati) values (${a.c}, ${i}, ${a.t}, ${a.n}, ${JSON.stringify(a)}::jsonb)`));
  }
  if (!same(old.stock, data.stock)) {
    ops.push(q`delete from giacenze`);
    Object.entries(data.stock || {}).forEach(([art, sedi]) => Object.entries(sedi).forEach(([sede, qta]) => ops.push(q`insert into giacenze (articolo, sede, quantita) values (${art}, ${sede}, ${qta})`)));
  }
  for (const [k, t] of Object.entries(LISTE)) {
    if (same(old[k], data[k])) continue;
    ops.push(q.query(`delete from ${t}`));
    (data[k] || []).forEach((x, i) => ops.push(q.query(`insert into ${t} (pos, id, dati) values ($1, $2, $3::jsonb)`, [i, idOf(k, x), JSON.stringify(x)])));
  }
  if (ops.length) await q.transaction(ops);
  return { ver: up[0].ver };
}
