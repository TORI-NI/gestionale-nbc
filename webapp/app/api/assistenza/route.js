/* Interventi e assistenza per lo staff. Le richieste dal sito arrivano da /api/pubblico/assistenza */
import { staff } from '@/lib/staff';
import { nuovaRichiesta, listRichieste, aggiornaRichiesta } from '@/lib/assistenza';

const STAFF = ['admin', 'tec', 'acc', 'comm', 'log'];

export async function POST(req) {
  const u = await staff(STAFF);
  if (!u) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  const b = await req.json().catch(() => null);
  if (!b || JSON.stringify(b).length > 8000) return Response.json({ error: 'Richiesta non valida' }, { status: 400 });
  const r = await nuovaRichiesta(b, ['Banco', 'Telefono', 'Email', 'Interna'].includes(b.origine) ? b.origine : 'Staff');
  if (r.err) return Response.json({ error: r.err }, { status: 400 });
  return Response.json({ ok: r.ok });
}
export async function GET() {
  if (!(await staff(STAFF))) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  return Response.json({ richieste: await listRichieste() });
}
export async function PATCH(req) {
  const u = await staff(STAFF);
  if (!u) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  try { return Response.json({ richiesta: await aggiornaRichiesta(String(b.codice || ''), b, u.n) }); }
  catch (e) { return Response.json({ error: e.message }, { status: 400 }); }
}
