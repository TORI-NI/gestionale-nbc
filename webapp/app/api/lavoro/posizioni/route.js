/* Posizioni: gestione per amministratore e amministrazione. Il sito legge quelle aperte da /api/pubblico/posizioni */
import { staff } from '@/lib/staff';
import { listPosizioni, salvaPosizione } from '@/lib/lavoro';

const HR = ['admin', 'amm'];
export async function GET(req) {
  if (!(await staff(HR))) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  return Response.json({ posizioni: await listPosizioni({ tutte: true }) });
}
export async function POST(req) {
  if (!(await staff(HR))) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  try { return Response.json({ posizione: await salvaPosizione(await req.json()) }); }
  catch (e) { return Response.json({ error: e.message }, { status: 400 }); }
}
