/* Sessione dello staff: cookie httpOnly firmato (HMAC-SHA256) con scadenza per inattività. Solo lato server. */
import crypto from 'node:crypto';
import { cookies } from 'next/headers';

const NAME = 'nbg_sess';
export const DEMO = process.env.NEXT_PUBLIC_DEMO_MODE !== '0';
/* in uso reale la chiave è obbligatoria: senza, i cookie di sessione si potrebbero falsificare */
const SECRET = process.env.SESSION_SECRET || (DEMO ? 'solo-demo-locale' : null);
if (!SECRET || (!DEMO && SECRET.length < 32)) throw new Error('SESSION_SECRET mancante o troppo corta (almeno 32 caratteri): impostala in .env.local');

const b64 = s => Buffer.from(s).toString('base64url');
const sign = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');

export async function readSession() {
  const raw = (await cookies()).get(NAME)?.value;
  if (!raw) return null;
  const [body, sig] = raw.split('.');
  if (!body || !sig) return null;
  const good = sign(body);
  if (good.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(good), Buffer.from(sig))) return null;
  try {
    const s = JSON.parse(Buffer.from(body, 'base64url').toString());
    if (!s.exp || s.exp < Date.now()) return null;
    return s;
  } catch { return null; }
}

export async function writeSession(uid, minutes) {
  const body = b64(JSON.stringify({ uid, min: minutes, exp: Date.now() + minutes * 60000 }));
  (await cookies()).set(NAME, body + '.' + sign(body), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: minutes * 60 });
}

/* prolunga la sessione a ogni attività */
export async function touchSession(s) { if (s) await writeSession(s.uid, s.min || 20); }

export async function clearSession() { (await cookies()).delete(NAME); }
