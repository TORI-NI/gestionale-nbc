/* Controllo ruolo lato server: restituisce l'utente della sessione se ha uno dei ruoli indicati */
import { readSession } from './session';
import { listUsers } from './db';

export async function staff(ruoli) {
  const s = await readSession(); if (!s) return null;
  const u = (await listUsers()).find(x => x.id === s.uid);
  return u && ruoli.includes(u.r) ? u : null;
}
