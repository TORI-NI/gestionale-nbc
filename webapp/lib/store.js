'use client';
/* Store dell'app.
   S  = dati aziendali condivisi (salvati sul database, o nel browser se il database non è configurato)
   UI = stato personale della schermata (sezione aperta, filtri, tema, chat…), salvato solo nel browser
   Tutte le azioni modificano S/UI e poi chiamano commit(): React ridisegna e i dati vengono salvati. */
import { useSyncExternalStore } from 'react';

export let S = null;
export const UI = {
  me: null, view: 'dash', sel: null, tab: 'dati', theme: 'light',
  fR: 'Aperte', fC: 'Attivi', fS: 'Tutte', tabM: 'giac', tabI: 'corr', tabS: 'prev', tabR: 'mod',
  chCanale: 'Telefono', chat: [], chatSt: { step: 0 }, aiLog: null, modoF: 'API',
  modal: null, toasts: [], tourI: -1, lastView: '', sessLast: Date.now(), warned: false,
};
const UI_KEYS = ['view', 'sel', 'tab', 'theme', 'fR', 'fC', 'fS', 'tabM', 'tabI', 'tabS', 'tabR', 'chCanale', 'modoF'];

let version = 0;
const listeners = new Set();
const subscribe = l => { listeners.add(l); return () => listeners.delete(l); };
export function useStore() { useSyncExternalStore(subscribe, () => version, () => version); return S; }

/* ---------- persistenza ---------- */
export const persist = { mode: 'local', ver: 0, timer: null, onConflict: null, saving: false, dirty: false };
const LS_DATA = 'nbgest-dati-v2', LS_UI = 'nbgest-ui-v1';

export function setS(x) { S = x; }
export function commit({ save = true } = {}) {
  version++;
  listeners.forEach(l => l());
  try { const o = {}; UI_KEYS.forEach(k => (o[k] = UI[k])); localStorage.setItem(LS_UI, JSON.stringify(o)); } catch (e) {}
  if (save && S) scheduleSave();
}
export function loadUI() {
  try { const o = JSON.parse(localStorage.getItem(LS_UI) || '{}'); UI_KEYS.forEach(k => { if (o[k] !== undefined) UI[k] = o[k]; }); } catch (e) {}
}
function scheduleSave() {
  persist.dirty = true;
  clearTimeout(persist.timer);
  persist.timer = setTimeout(saveNow, 400);
}
export async function saveNow() {
  if (!S || !persist.dirty) return;
  persist.dirty = false;
  if (persist.mode === 'local') { try { localStorage.setItem(LS_DATA, JSON.stringify(S)); } catch (e) {} return; }
  if (persist.mode === 'attesa') { persist.dirty = false; return; } // database presente ma accesso non ancora fatto: niente salvataggi
  if (persist.saving) { persist.dirty = true; clearTimeout(persist.timer); persist.timer = setTimeout(saveNow, 400); return; }
  persist.saving = true;
  try {
    const r = await fetch('/api/state', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ver: persist.ver, data: S }) });
    if (r.status === 409) { const j = await r.json(); persist.ver = j.ver; S = j.data; persist.onConflict?.(); version++; listeners.forEach(l => l()); }
    else if (r.ok) { const j = await r.json(); persist.ver = j.ver; }
    else persist.dirty = true;
  } catch (e) { persist.dirty = true; }
  finally { persist.saving = false; }
}
/* carica i dati: dal database se disponibile, altrimenti dal browser; seed() se vuoti */
export async function loadData(seed) {
  try {
    const r = await fetch('/api/state', { cache: 'no-store' });
    /* database presente ma serve l'accesso: dati provvisori in sola lettura, si ricaricano dopo il login (vedi riprendiDopoLogin) */
    if (r.status === 401) { persist.mode = 'attesa'; S = seed(); return; }
    if (r.ok) {
      const j = await r.json();
      if (j.mode === 'db') {
        persist.mode = 'db'; persist.ver = j.ver;
        if (j.data) { S = Object.assign(seed(), j.data); return; }
        S = seed(); persist.dirty = true; await saveNow(); return;
      }
    }
  } catch (e) {}
  persist.mode = 'local';
  try { const x = localStorage.getItem(LS_DATA); if (x) { S = Object.assign(seed(), JSON.parse(x)); return; } } catch (e) {}
  S = seed();
}
/* dopo l'accesso: se i dati aspettavano il login, si caricano ora dal database */
export async function riprendiDopoLogin(seed) {
  if (persist.mode !== 'attesa') return;
  await loadData(seed);
  commit({ save: false });
}
export async function resetData(seed) {
  S = seed(); persist.dirty = true; await saveNow(); commit({ save: false });
}
