import { findUserByEmail, checkPassword, setFails, registraTentativo, addAccesso, sicurezza, listUsers } from '@/lib/db';
import { writeSession } from '@/lib/session';

const dev = req => /Mobi/.test(req.headers.get('user-agent') || '') ? 'Smartphone · browser' : 'Computer · browser';
const hhmm = t => new Date(t).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
const MAX_CAMPO = 200;

export async function POST(req) {
  const b = await req.json().catch(() => ({}));
  const email = String(b.email || '').trim().toLowerCase().slice(0, MAX_CAMPO), pwd = String(b.password || '').slice(0, MAX_CAMPO);
  /* le regole di sicurezza arrivano solo dal server (database o impostazione dell'amministratore), mai dal browser */
  const sic = await sicurezza();
  const bloccato = async (until) => {
    await addAccesso(email, 'Rifiutato: account bloccato', dev(req));
    return Response.json({ ok: false, msg: `Account bloccato fino alle ${hhmm(until)} dopo ${sic.tentativi} tentativi falliti. L'amministratore è stato avvisato.` }, { status: 423 });
  };
  const u = await findUserByEmail(email);
  if (!u) {
    await addAccesso(email, 'Credenziali non valide', dev(req));
    return Response.json({ ok: false, msg: `Credenziali non valide. Tentativo 1 di ${sic.tentativi}.` }, { status: 401 });
  }
  if (u.lock > Date.now()) return bloccato(u.lock);
  /* il tentativo si conta prima di verificare la password: richieste in parallelo non superano il limite */
  const n = await registraTentativo(email);
  if (n > sic.tentativi) {
    const until = Date.now() + sic.blocco * 60000;
    await setFails(email, 0, until);
    return bloccato(until);
  }
  if (!(await checkPassword(u, pwd))) {
    if (n >= sic.tentativi) {
      await setFails(email, 0, Date.now() + sic.blocco * 60000);
      await addAccesso(email, 'Account bloccato', dev(req));
      return Response.json({ ok: false, locked: true, msg: `Credenziali non valide. Raggiunti ${sic.tentativi} tentativi: account bloccato per ${sic.blocco} minuti.` }, { status: 401 });
    }
    await addAccesso(email, 'Credenziali non valide', dev(req));
    return Response.json({ ok: false, msg: `Credenziali non valide. Tentativo ${n} di ${sic.tentativi}.` }, { status: 401 });
  }
  await setFails(email, 0);
  await addAccesso(email, 'Riuscito', dev(req));
  await writeSession(u.id, sic.sessione);
  return Response.json({ ok: true, user: u.id, users: await listUsers(), sessione: sic.sessione });
}
