/* Sessione dello staff: cookie httpOnly firmato (HMAC-SHA256) con scadenza per inattività. Solo lato server.
   Ogni sessione ha un identificativo casuale (sid): all'uscita viene revocato, così un cookie copiato non vale più. */
import crypto from 'node:crypto';
import { cookies } from 'next/headers';

const NAME = 'nbg_sess';
export const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE !== '0';

/* Memoria del processo: chiave demo casuale e sessioni revocate (sopravvive al ricaricamento a caldo in sviluppo). */
const mem = globalThis.__nbgSess || (globalThis.__nbgSess = { demoKey: null, revocate: new Map() });

/* In uso reale la chiave è obbligatoria (senza, i cookie si potrebbero falsificare).
   In demo, senza chiave, se ne genera una casuale a ogni avvio: mai una chiave fissa scritta nel codice. */
function secret() {
  const env = process.env.SESSION_SECRET || '';
  if (!DEMO && env.length < 32) throw new Error('SESSION_SECRET mancante o troppo corta (almeno 32 caratteri): impostala in .env.local');
  if (env) return env;
  if (!mem.demoKey) mem.demoKey = crypto.randomBytes(32).toString('base64url');
  return mem.demoKey;
}
const SECRET = secret();

const b64 = s => Buffer.from(s).toString('base64url');
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');

function revocata(sid) {
  const now = Date.now();
  for (const [k, exp] of mem.revocate) if (exp < now) mem.revocate.delete(k);
  return !sid || mem.revocate.has(sid);
}

export async function readSession() {
  const raw = (await cookies()).get(NAME)?.value;
  if (!raw) return null;
  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  const good = sign(body);
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (!s.exp || s.exp < Date.now() || revocata(s.sid)) return null;
    return s;
  } catch { return null; }
}

export async function writeSession(uid, minutes, sid = crypto.randomBytes(16).toString('base64url')) {
  const body = b64(JSON.stringify({ uid, sid, min: minutes, exp: Date.now() + minutes * 60000 }));
  (await cookies()).set(NAME, body + '.' + sign(body), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: minutes * 60 });
}

/* prolunga la sessione a ogni attività (stesso sid) */
export async function touchSession(s) { if (s) await writeSession(s.uid, s.min || 20, s.sid); }

/* uscita: revoca la sessione corrente fino alla sua scadenza naturale, poi cancella il cookie */
export async function clearSession() {
  const s = await readSession();
  if (s?.sid) mem.revocate.set(s.sid, s.exp);
  (await cookies()).delete(NAME);
}
