/* API pubbliche per il sito vetrina dell'azienda (i clienti non accedono al gestionale).
   Chi può chiamarle:
   - le pagine dello stesso gestionale (stessa origine), usate come anteprima;
   - il sito vetrina dal browser, se il suo dominio è in SITO_ORIGINI (es. https://www.nbcomputers.it), grazie a CORS;
   - il server del sito vetrina, con l'intestazione X-Api-Key uguale a SITO_API_KEY.
   Le chiavi stanno solo in .env.local. Ogni invio ha anche il campo trappola anti-bot e un limite di frequenza. */
import crypto from 'node:crypto';

const origini = () => String(process.env.SITO_ORIGINI || '').split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
const stesso = req => { const o = req.headers.get('origin'); if (!o) return false; try { return new URL(o).host === req.headers.get('host'); } catch { return false; } };
const chiaveOk = req => {
  const k = process.env.SITO_API_KEY, h = req.headers.get('x-api-key') || '';
  if (!k || !h || k.length !== h.length) return false;
  return crypto.timingSafeEqual(Buffer.from(k), Buffer.from(h));
};

export function corsHeaders(req) {
  const o = (req.headers.get('origin') || '').replace(/\/$/, '');
  const h = { 'Vary': 'Origin' };
  if (o && origini().includes(o)) Object.assign(h, { 'Access-Control-Allow-Origin': o, 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS', 'Access-Control-Allow-Headers': 'content-type, x-api-key', 'Access-Control-Max-Age': '600' });
  return h;
}
/* true se la chiamata arriva da una fonte ammessa */
export function ammesso(req) {
  if (chiaveOk(req)) return true;
  if (req.headers.get('sec-fetch-site') === 'same-origin') return true; // pagine del gestionale stesso
  const o = (req.headers.get('origin') || '').replace(/\/$/, '');
  if (!o) return false;             // niente origine e niente chiave: rifiutata
  return stesso(req) || origini().includes(o);
}
export const json = (req, body, status = 200) => Response.json(body, { status, headers: corsHeaders(req) });
export const opzioni = req => new Response(null, { status: 204, headers: corsHeaders(req) });
/* Indirizzo del visitatore per il limite di invii. Dietro un proxy (es. Cloudflare) impostare NBG_IP_HEADER
   (es. cf-connecting-ip). Altrimenti si usa l'ULTIMO indirizzo di x-forwarded-for, aggiunto dal proxy più vicino:
   il primo lo sceglie il visitatore e cambiandolo a ogni invio si aggirerebbe il limite. */
export const ipDi = req => {
  const h = process.env.NBG_IP_HEADER;
  if (h) return (req.headers.get(h) || '').trim() || 'sconosciuto';
  const xff = (req.headers.get('x-forwarded-for') || '').split(',').map(s => s.trim()).filter(Boolean);
  return xff.at(-1) || req.headers.get('x-real-ip') || 'locale';
};
