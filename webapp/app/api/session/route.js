import { readSession, touchSession, DEMO } from '@/lib/session';
import { listUsers, hasDb } from '@/lib/db';

export async function GET() {
  const s = await readSession();
  return Response.json({ user: s?.uid || null, users: await listUsers(), demo: DEMO, db: hasDb() });
}
/* "Resta connesso" e attività dell'utente: prolunga la sessione */
export async function POST() {
  const s = await readSession();
  if (!s) return Response.json({ ok: false }, { status: 401 });
  await touchSession(s);
  return Response.json({ ok: true });
}
