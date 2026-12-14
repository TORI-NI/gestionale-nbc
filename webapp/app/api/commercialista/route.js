/* Trasmissione dei preventivi accettati al commercialista: solo amministratore e amministrazione */
import { staff } from '@/lib/staff';
import { DEMO } from '@/lib/session';
import { trasmetti, listTrasmissioni, CANALI } from '@/lib/commercialista';

const HR = ['admin', 'amm'];
const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const s = (v, n = 300) => String(v ?? '').slice(0, n);
const n = v => (Number.isFinite(Number(v)) ? Number(v) : 0);

export async function GET() {
  if (!(await staff(HR))) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  return Response.json({ trasmissioni: await listTrasmissioni(), canali: CANALI, demo: DEMO });
}
export async function POST(req) {
  const u = await staff(HR);
  if (!u) return Response.json({ error: 'Non autorizzato' }, { status: 403 });
  const raw = await req.text();
  if (raw.length > 500000) return Response.json({ error: 'Troppi dati in una sola trasmissione' }, { status: 413 });
  let b; try { b = JSON.parse(raw); } catch { return Response.json({ error: 'Richiesta non valida' }, { status: 400 }); }
  const dest = s(b.dest, 160).trim();
  if (!MAIL.test(dest)) return Response.json({ error: 'Imposta un indirizzo email o PEC valido del commercialista' }, { status: 400 });
  if (!Array.isArray(b.pvs) || !b.pvs.length || b.pvs.length > 200) return Response.json({ error: 'Nessun preventivo da trasmettere' }, { status: 400 });
  const pvs = b.pvs.map(p => ({
    id: s(p.id, 30), data: n(p.data) || Date.parse(p.data) || null, accettatoDa: s(p.accettatoDa, 120), ordine: s(p.ordine, 30),
    cliente: Object.fromEntries(['cod', 'nome', 'tipo', 'piva', 'cf', 'sdi', 'pec', 'ind', 'email'].map(k => [k, s(p.cliente?.[k], 200)])),
    righe: (p.righe || []).slice(0, 300).map(r => ({ codice: s(r.codice, 40), descr: s(r.descr, 200), tipo: s(r.tipo, 30), qty: n(r.qty), prezzo: n(r.prezzo), sconto: n(r.sconto), imponibile: n(r.imponibile), ivaPct: n(r.ivaPct), iva: n(r.iva), totale: n(r.totale), ricorrente: !!r.ricorrente })),
    totali: { imponibile: n(p.totali?.imponibile), iva: n(p.totali?.iva), totale: n(p.totali?.totale), mensile: n(p.totali?.mensile) },
  }));
  const azienda = { nome: s(b.azienda?.nome, 120) || 'Bitrova Demo S.r.l.', ind: s(b.azienda?.ind, 200), piva: s(b.azienda?.piva, 20) };
  try { return Response.json(await trasmetti({ canale: s(b.canale, 10), dest, pvs, azienda, utente: u.n, demo: DEMO })); }
  catch (e) { return Response.json({ error: e.message || 'Trasmissione non riuscita' }, { status: 502 }); }
}
