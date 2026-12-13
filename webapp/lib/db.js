/* Accesso al database Neon (Postgres). Se DATABASE_URL non è impostata l'app lavora in modalità locale:
   i dati restano nel browser e l'accesso usa gli utenti dimostrativi (password "demo"). Solo lato server. */
import { neon } from '@neondatabase/serverless';
import bcrypt from 'bcryptjs';
import { DEMO_USERS } from './users';

let _sql = null;
export function sql() {
  if (!process.env.DATABASE_URL) return null;
  if (!_sql) _sql = neon(process.env.DATABASE_URL);
  return _sql;
}
export const hasDb = () => !!process.env.DATABASE_URL;

/* memoria del server per la modalità locale (tentativi di accesso e registro accessi) */
const mem = globalThis.__nbgMem || (globalThis.__nbgMem = { fails: {}, lock: {}, accessi: [] });

const DEF_SIC = { tentativi: 4, blocco: 15, sessione: 20 };
/* limiti fissi: nemmeno l'amministratore può disattivare il blocco o allungare troppo la sessione */
const LIMITI_SIC = { tentativi: [1, 20], blocco: [1, 1440], sessione: [5, 480] };
export function normalizzaSicurezza(sic) {
  const out = { ...DEF_SIC };
  for (const [k, [min, max]] of Object.entries(LIMITI_SIC)) {
    const v = Math.round(Number(sic?.[k]));
    if (Number.isFinite(v)) out[k] = Math.min(max, Math.max(min, v));
  }
  return out;
}
export async function sicurezza() {
  const q = sql(); if (!q) return mem.sic || DEF_SIC;
  try { const r = await q`select valore from impostazioni where chiave = 'sicurezza'`; return normalizzaSicurezza(r[0]?.valore); } catch { return DEF_SIC; }
}
/* solo per la modalità locale, e solo dall'API riservata all'amministratore */
export function setMemSicurezza(sic) { if (sic) mem.sic = normalizzaSicurezza(sic); }

export async function listUsers() {
  const q = sql(); if (!q) return DEMO_USERS;
  const r = await q`select id, nome as n, ruolo as r, email as e, sede from utenti where attivo order by ordine, nome`;
  return r.map(u => ({ ...u, sede: u.sede || undefined }));
}

export async function findUserByEmail(email) {
  const q = sql();
  if (!q) { const u = DEMO_USERS.find(x => x.e === email); return u ? { ...u, hash: null, fails: mem.fails[email] || 0, lock: mem.lock[email] || 0 } : null; }
  const r = await q`select id, nome as n, ruolo as r, email as e, sede, password_hash as hash, tentativi_falliti as fails, bloccato_fino from utenti where lower(email) = ${email} and attivo`;
  if (!r[0]) return null;
  return { ...r[0], lock: r[0].bloccato_fino ? new Date(r[0].bloccato_fino).getTime() : 0 };
}

export async function checkPassword(u, pwd) {
  /* la password "demo" vale solo per gli utenti dimostrativi senza database: mai per un utente del database senza hash */
  if (!u.hash) return !hasDb() && process.env.NEXT_PUBLIC_DEMO_MODE !== '0' && pwd === 'demo';
  return bcrypt.compare(pwd, u.hash);
}

export async function getLock(email) {
  const q = sql(); if (!q) return mem.lock[email] || 0;
  const r = await q`select bloccato_fino from utenti where lower(email) = ${email}`;
  return r[0]?.bloccato_fino ? new Date(r[0].bloccato_fino).getTime() : 0;
}
export async function setFails(email, n, lockUntil = 0) {
  const q = sql();
  if (!q) { mem.fails[email] = n; if (lockUntil) mem.lock[email] = lockUntil; return; }
  await q`update utenti set tentativi_falliti = ${n}, bloccato_fino = ${lockUntil ? new Date(lockUntil) : null} where lower(email) = ${email}`;
}
/* Conta il tentativo PRIMA di verificare la password, in modo atomico: richieste in parallelo
   non possono superare il limite. Restituisce il numero di tentativi consecutivi (questo incluso). */
export async function registraTentativo(email) {
  const q = sql();
  if (!q) { mem.fails[email] = (mem.fails[email] || 0) + 1; return mem.fails[email]; }
  const r = await q`update utenti set tentativi_falliti = coalesce(tentativi_falliti, 0) + 1 where lower(email) = ${email} and attivo returning tentativi_falliti`;
  return r[0]?.tentativi_falliti || 0;
}
export async function unlock(email) {
  const q = sql(); if (!q) { delete mem.lock[email]; mem.fails[email] = 0; return; }
  await q`update utenti set tentativi_falliti = 0, bloccato_fino = null where lower(email) = ${email}`;
}
export async function lockedAccounts() {
  const q = sql(); if (!q) return Object.entries(mem.lock).filter(([, v]) => v > Date.now()).map(([e, v]) => ({ e, until: v }));
  const r = await q`select email as e, bloccato_fino from utenti where bloccato_fino > now()`;
  return r.map(x => ({ e: x.e, until: new Date(x.bloccato_fino).getTime() }));
}

export async function addAccesso(email, esito, dev) {
  const q = sql();
  if (!q) { mem.accessi.unshift({ q: Date.now(), e: email, esito, dev }); mem.accessi.length = Math.min(mem.accessi.length, 500); return; }
  await q`insert into accessi (email, esito, dispositivo) values (${email}, ${esito}, ${dev})`;
}
export async function listAccessi() {
  const q = sql(); if (!q) return mem.accessi;
  const r = await q`select extract(epoch from quando) * 1000 as q, email as e, esito, dispositivo as dev from accessi order by quando desc limit 300`;
  return r.map(x => ({ ...x, q: Number(x.q) }));
}
