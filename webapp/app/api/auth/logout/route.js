import { readSession, clearSession } from '@/lib/session';
import { addAccesso, listUsers } from '@/lib/db';

export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  const s = await readSession();
  if (s) { const u = (await listUsers()).find(x => x.id === s.uid); if (u) await addAccesso(u.e, b.why === 'scaduta' ? 'Sessione scaduta' : 'Uscita', 'Computer · browser'); }
  await clearSession();
  return Response.json({ ok: true });
}
