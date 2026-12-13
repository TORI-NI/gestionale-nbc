/* Registro accessi e account bloccati: solo amministratore */
import { readSession } from '@/lib/session';
import { listAccessi, lockedAccounts, unlock, listUsers, hasDb, setMemSicurezza, normalizzaSicurezza } from '@/lib/db';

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
/* Regole di sicurezza (tentativi, blocco, durata sessione): solo l'amministratore.
   Senza database restano nella memoria del server; con il database si salvano con i dati (impostazione "sicurezza"). */
export async function PUT(req) {
  if (!(await admin())) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  const { sicurezza } = await req.json().catch(() => ({}));
  const sic = normalizzaSicurezza(sicurezza);
  if (!hasDb()) setMemSicurezza(sic);
  return Response.json({ ok: true, sicurezza: sic });
}
