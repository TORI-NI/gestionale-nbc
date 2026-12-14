import { findUserByEmail, checkPassword, setFails, addAccesso, sicurezza, setMemSicurezza, hasDb, listUsers } from '@/lib/db';
import { writeSession } from '@/lib/session';

const dev = req => /Mobi/.test(req.headers.get('user-agent') || '') ? 'Smartphone · browser' : 'Computer · browser';
const hhmm = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });

export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || '').trim().toLowerCase(), pwd = String(b.password || '');
  if (!hasDb()) setMemSicurezza(b.sic);
  const sic = await sicurezza();
  const u = await findUserByEmail(email);
  if (u && u.lock > Date.now()) {
    await addAccesso(email, 'Rifiutato: account bloccato', dev(req));
    return Response.json({ ok: false, msg: `Account bloccato fino alle ${hhmm(u.lock)} dopo ${sic.tentativi} tentativi falliti. L'amministratore è stato avvisato.` }, { status: 423 });
  }
  if (!u || !(await checkPassword(u, pwd))) {
    const n = (u?.fails || 0) + 1;
    if (u && n >= sic.tentativi) {
      await setFails(email, 0, Date.now() + sic.blocco * 60000);
      await addAccesso(email, 'Account bloccato', dev(req));
      return Response.json({ ok: false, locked: true, msg: `Credenziali non valide. Raggiunti ${sic.tentativi} tentativi: account bloccato per ${sic.blocco} minuti.` }, { status: 401 });
    }
    if (u) await setFails(email, n);
    await addAccesso(email, 'Credenziali non valide', dev(req));
    return Response.json({ ok: false, msg: `Credenziali non valide. Tentativo ${u ? n : 1} di ${sic.tentativi}.` }, { status: 401 });
  }
  await setFails(email, 0);
  await addAccesso(email, 'Riuscito', dev(req));
  await writeSession(u.id, sic.sessione);
  return Response.json({ ok: true, user: u.id, users: await listUsers(), sessione: sic.sessione });
}
