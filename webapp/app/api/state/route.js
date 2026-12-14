/* Dati aziendali condivisi. Senza DATABASE_URL risponde "local" e il browser li conserva da sé.
   Con il database: lettura e scrittura con controllo di versione (409 se un collega ha salvato prima). */
import { readSession, touchSession, DEMO } from '@/lib/session';
import { hasDb } from '@/lib/db';
import { loadState, saveState } from '@/lib/statedb';

export async function GET() {
  if (!hasDb()) return Response.json({ mode: 'local' });
  const s = await readSession();
  if (!s && !DEMO) return Response.json({ error: 'Non autorizzato' }, { status: 401 });
  const { ver, data } = await loadState();
  return Response.json({ mode: 'db', ver, data });
}
export async function PUT(req) {
  if (!hasDb()) return Response.json({ mode: 'local' });
  const s = await readSession();
  if (!s && !DEMO) return Response.json({ error: 'Non autorizzato' }, { status: 401 });
  const b = await req.json();
  const r = await saveState(b.ver, b.data);
  if (s) await touchSession(s);
  if (r.conflict) return Response.json({ ver: r.ver, data: r.data }, { status: 409 });
  return Response.json({ ver: r.ver });
}
