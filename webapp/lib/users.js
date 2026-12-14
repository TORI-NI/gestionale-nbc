/* Ruoli e utenti dello staff. Se il database è collegato, l'elenco arriva dalla tabella "utenti"
   e sostituisce questo (vedi setUsers); questo elenco serve per la modalità demo e per il primo avvio. */
export const ROLES = { admin: 'Amministratore', comm: 'Commerciale', acc: 'Accoglienza e banco', amm: 'Amministrazione', log: 'Logistica e acquisti', mag: 'Magazzino (sede)', tec: 'Tecnico' };

export const DEMO_USERS = [
  { id: 'nb', n: 'N. Bartoli', r: 'admin', e: 'n.bartoli@demo.it' },
  { id: 'mb', n: 'M. Bianchi', r: 'comm', e: 'm.bianchi@demo.it' },
  { id: 'lv', n: 'L. Verdi', r: 'comm', e: 'l.verdi@demo.it' },
  { id: 'rg', n: 'R. Gialli', r: 'acc', e: 'r.gialli@demo.it' },
  { id: 'ac', n: 'A. Conti', r: 'amm', e: 'a.conti@demo.it' },
  { id: 'sc', n: 'S. Conti', r: 'log', e: 's.conti@demo.it' },
  { id: 'gr', n: 'G. Russo', r: 'mag', e: 'g.russo@demo.it', sede: 'Centrale' },
  { id: 'lm', n: 'L. Marini', r: 'tec', e: 'l.marini@demo.it' },
];

export const USERS = [...DEMO_USERS];
export function setUsers(list) { if (Array.isArray(list) && list.length) USERS.splice(0, USERS.length, ...list); }
