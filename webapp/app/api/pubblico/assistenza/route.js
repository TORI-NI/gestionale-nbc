/* POST /api/pubblico/assistenza → richiesta di assistenza dal sito vetrina (diventa un intervento nel gestionale) */
import { ammesso, json, opzioni, ipDi } from '@/lib/pubblico';
import { nuovaRichiesta, troppe } from '@/lib/assistenza';

export const OPTIONS = opzioni;
export async function POST(req) {
  if (!ammesso(req)) return json(req, { error: 'Origine non autorizzata' }, 403);
  const raw = await req.text();
  if (raw.length > 8000) return json(req, { error: 'Richiesta troppo grande' }, 413);
  let b; try { b = JSON.parse(raw); } catch { return json(req, { error: 'Richiesta non valida' }, 400); }
  if (b.sito) return json(req, { ok: 'AT-0000' }); // campo trappola compilato: invio automatico, ignorato
  if (troppe(ipDi(req), 'n')) return json(req, { error: 'Troppi invii ravvicinati: riprovi tra qualche minuto.' }, 429);
  const r = await nuovaRichiesta(b, 'Sito');
  return r.err ? json(req, { error: r.err }, 400) : json(req, { ok: r.ok });
}
