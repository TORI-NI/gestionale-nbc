/* Dati aziendali condivisi. Senza DATABASE_URL risponde "local" e il browser li conserva da sé.
   Con il database: lettura e scrittura con controllo di versione (409 se un collega ha salvato prima).
   Sempre con accesso (anche in demo); le regole di sicurezza le cambia solo l'amministratore.
   NB: i permessi per singola sezione arriveranno con il salvataggio per tabelle (issue "allineare il salvataggio"). */
import { readSession, touchSession } from '@/lib/session';
import { hasDb, listUsers, normalizzaSicurezza } from '@/lib/db';
import { loadState, saveState } from '@/lib/statedb';

const vietato = msg => Response.json({ error: msg }, { status: 403 });
const stessa = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/* scrittura solo dalle pagine del gestionale: un altro sito non può salvare usando il cookie dell'utente */
function origineOk(req) {
  const o = req.headers.get('origin');
  if (!o) return true;
  try { return new URL(o).host === new URL(req.url).host; } catch { return false; }
}

async function utente() {
  const s = await readSession();
  if (!s) return { s: null, u: null };
  return { s, u: (await listUsers()).find(x => x.id === s.uid) || null };
}

export async function GET() {
  if (!hasDb()) return Response.json({ mode: 'local' });
  const { u } = await utente();
  if (!u) return Response.json({ error: 'Non autorizzato' }, { status: 401 });
  const { ver, data } = await loadState();
  return Response.json({ mode: 'db', ver, data });
}

export async function PUT(req) {
  if (!hasDb()) return Response.json({ mode: 'local' });
  if (!origineOk(req)) return vietato('Origine non autorizzata');
  const { s, u } = await utente();
  if (!u) return Response.json({ error: 'Non autorizzato' }, { status: 401 });
  const b = await req.json().catch(() => null);
  if (!b || typeof b.data !== 'object' || b.data === null) return Response.json({ error: 'Richiesta non valida' }, { status: 400 });
  const data = { ...b.data };
  if (data.sicurezza !== undefined) {
    if (u.r === 'admin') data.sicurezza = normalizzaSicurezza(data.sicurezza);
    /* confronto sui valori effettivi (ordine delle chiavi e regole mancanti non contano) */
    else if (!stessa(normalizzaSicurezza((await loadState()).data?.sicurezza), normalizzaSicurezza(data.sicurezza))) return vietato('Solo l\'amministratore può cambiare le regole di sicurezza');
  }
  const r = await saveState(b.ver, data);
  await touchSession(s);
  if (r.conflict) return Response.json({ ver: r.ver, data: r.data }, { status: 409 });
  return Response.json({ ver: r.ver });
}
