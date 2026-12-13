/* Limite di frequenza in memoria: al massimo "max" eventi per chiave in una finestra di "finestraMs".
   La memoria resta limitata anche se arrivano moltissime chiavi diverse (indirizzi falsificati). */
const MAX_CHIAVI = 10000;

export function superaLimite(store, chiave, max, finestraMs) {
  const t = Date.now();
  if (store.size >= MAX_CHIAVI && !store.has(chiave)) {
    for (const [k, l] of store) if (!l.some(x => t - x < finestraMs)) store.delete(k);
    /* ancora pieno: si libera il più vecchio inserito (le Map conservano l'ordine di inserimento) */
    while (store.size >= MAX_CHIAVI) store.delete(store.keys().next().value);
  }
  const l = (store.get(chiave) || []).filter(x => t - x < finestraMs);
  if (l.length >= max) { store.set(chiave, l); return true; }
  l.push(t);
  store.set(chiave, l);
  return false;
}
