/* Solo in modalità demo: cambia utente senza password (selettore in alto a destra). */
import { DEMO, readSession, writeSession } from '@/lib/session';
import { addAccesso, listUsers, sicurezza } from '@/lib/db';

export async function POST(req) {
  if (!DEMO) return Response.json({ ok: false, msg: 'Non disponibile' }, { status: 403 });
  if (!(await readSession())) return Response.json({ ok: false }, { status: 401 });
  const { id } = await req.json().catch(() => ({}));
  const u = (await listUsers()).find(x => x.id === id);
  if (!u) return Response.json({ ok: false }, { status: 404 });
  await writeSession(u.id, (await sicurezza()).sessione);
  await addAccesso(u.e, 'Riuscito', 'Cambio utente (demo)');
  return Response.json({ ok: true, user: u.id });
}
