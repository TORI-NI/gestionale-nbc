/* Candidature: lettura e aggiornamento per amministratore e amministrazione. L'invio dal sito arriva da /api/pubblico/candidature */
import { staff } from '@/lib/staff';
import { listCandidature, aggiornaCandidatura } from '@/lib/lavoro';

const HR = ['admin', 'amm'];
export async function GET() {
  if (!(await staff(HR))) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  return Response.json({ candidature: await listCandidature() });
}
export async function PATCH(req) {
  if (!(await staff(HR))) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  try { return Response.json({ ok: await aggiornaCandidatura(String(b.id || ''), b) }); }
  catch (e) { return Response.json({ error: e.message }, { status: 400 }); }
}
