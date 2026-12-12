/* Registro accessi e account bloccati: solo amministratore */
import { readSession } from '@/lib/session';
import { listAccessi, lockedAccounts, unlock, listUsers } from '@/lib/db';

async function admin() {
  const s = await readSession(); if (!s) return null;
  const u = (await listUsers()).find(x => x.id === s.uid);
  return u?.r === 'admin' ? u : null;
}
export async function GET() {
  if (!(await admin())) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  return Response.json({ accessi: await listAccessi(), bloccati: await lockedAccounts() });
}
export async function POST(req) {
  if (!(await admin())) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  const { email } = await req.json().catch(() => ({}));
  if (email) await unlock(String(email).toLowerCase());
  return Response.json({ ok: true });
}
