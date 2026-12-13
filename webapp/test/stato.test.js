import { beforeEach, describe, expect, test, vi } from 'vitest';
import { fresh, put } from './helpers';

const store = { ver: 1, data: { sicurezza: { tentativi: 4, blocco: 15, sessione: 20 }, clienti: [] } };
vi.mock('@/lib/statedb', () => ({
  loadState: async () => structuredClone(store),
  saveState: async (ver, data) => { store.ver = ver + 1; store.data = data; return { ver: store.ver }; },
}));

const DB = { NEXT_PUBLIC_DEMO_MODE: '1', DATABASE_URL: 'postgres://u:p@example.invalid/db' };

async function loginAs(uid) {
  const { writeSession } = await import('@/lib/session');
  await writeSession(uid, 20);
}
async function route() {
  const db = await import('@/lib/db');
  vi.spyOn(db, 'listUsers').mockResolvedValue([{ id: 'nb', r: 'admin' }, { id: 'lm', r: 'tec' }]);
  return import('@/app/api/state/route');
}

describe('/api/state with a database', () => {
  beforeEach(async () => {
    await fresh(DB);
    store.ver = 1;
    store.data = { sicurezza: { tentativi: 4, blocco: 15, sessione: 20 }, clienti: [] };
  });

  test('refuses to read or write company data without a session, even in demo mode', async () => {
    const r = await route();
    expect((await r.GET()).status).toBe(401);
    expect((await r.PUT(put('/api/state', { ver: 1, data: store.data }))).status).toBe(401);
  });

  test('a logged-in technician can save ordinary data', async () => {
    const r = await route();
    await loginAs('lm');
    const data = { ...store.data, clienti: [{ id: 'C1' }] };
    expect((await r.PUT(put('/api/state', { ver: 1, data }))).status).toBe(200);
    expect(store.data.clienti).toEqual([{ id: 'C1' }]);
  });

  test('a technician saving a fresh database with the default rules is not blocked', async () => {
    const r = await route();
    store.data = { clienti: [] };
    await loginAs('lm');
    const data = { clienti: [], sicurezza: { sessione: 20, blocco: 15, tentativi: 4 } };
    expect((await r.PUT(put('/api/state', { ver: 1, data }))).status).toBe(200);
  });

  test('only the administrator can change the security rules', async () => {
    const r = await route();
    await loginAs('lm');
    const data = { ...store.data, sicurezza: { tentativi: 1000, blocco: 0, sessione: 9999 } };
    expect((await r.PUT(put('/api/state', { ver: 1, data }))).status).toBe(403);
    expect(store.data.sicurezza.tentativi).toBe(4);
  });

  test('the administrator\'s security rules are kept within safe limits', async () => {
    const r = await route();
    await loginAs('nb');
    const data = { ...store.data, sicurezza: { tentativi: 1000, blocco: 0, sessione: 9999 } };
    expect((await r.PUT(put('/api/state', { ver: 1, data }))).status).toBe(200);
    expect(store.data.sicurezza).toEqual({ tentativi: 20, blocco: 1, sessione: 480 });
  });

  test('a write from another site is refused', async () => {
    const r = await route();
    await loginAs('nb');
    const res = await r.PUT(put('/api/state', { ver: 1, data: store.data }, { origin: 'https://evil.example' }));
    expect(res.status).toBe(403);
  });
});

describe('/api/accessi security rules', () => {
  test('only the administrator can set them, and they are clamped', async () => {
    await fresh({ NEXT_PUBLIC_DEMO_MODE: '1' });
    const db = await import('@/lib/db');
    vi.spyOn(db, 'listUsers').mockResolvedValue([{ id: 'nb', r: 'admin' }, { id: 'lm', r: 'tec' }]);
    const acc = await import('@/app/api/accessi/route');
    await loginAs('lm');
    expect((await acc.PUT(put('/api/accessi', { sicurezza: { tentativi: 99 } }))).status).toBe(403);
    await loginAs('nb');
    const res = await acc.PUT(put('/api/accessi', { sicurezza: { tentativi: 99, blocco: 0 } }));
    expect((await res.json()).sicurezza).toEqual({ tentativi: 20, blocco: 1, sessione: 20 });
    expect(await db.sicurezza()).toEqual({ tentativi: 20, blocco: 1, sessione: 20 });
  });
});
