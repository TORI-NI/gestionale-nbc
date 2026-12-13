import crypto from 'node:crypto';
import { describe, expect, test, vi } from 'vitest';
import { fresh, jar, post } from './helpers';

const ADMIN = 'n.bartoli@nbcomputers.it';
const forge = (secret, uid) => {
  const body = Buffer.from(JSON.stringify({ uid, min: 20, exp: Date.now() + 600000 })).toString('base64url');
  return `${body}.${crypto.createHmac('sha256', secret).update(body).digest('base64url')}`;
};

describe('session cookie', () => {
  test('a cookie signed with the old public demo key is not accepted', async () => {
    await fresh({ NEXT_PUBLIC_DEMO_MODE: '1', SESSION_SECRET: '' });
    const { readSession } = await import('@/lib/session');
    jar.set('nbg_sess', forge('solo-demo-locale', 'nb'));
    expect(await readSession()).toBeNull();
  });

  test('real mode refuses to start without a long SESSION_SECRET', async () => {
    await fresh({ NEXT_PUBLIC_DEMO_MODE: '0', SESSION_SECRET: 'corta' });
    await expect(import('@/lib/session')).rejects.toThrow(/SESSION_SECRET/);
  });

  test('after logout the old cookie value no longer opens a session', async () => {
    await fresh({ NEXT_PUBLIC_DEMO_MODE: '1' });
    const login = await import('@/app/api/auth/login/route');
    const logout = await import('@/app/api/auth/logout/route');
    const { readSession } = await import('@/lib/session');
    expect((await login.POST(post('/api/auth/login', { email: ADMIN, password: 'demo' }))).status).toBe(200);
    const stolen = jar.get('nbg_sess');
    await logout.POST(post('/api/auth/logout', {}));
    jar.set('nbg_sess', stolen);
    expect(await readSession()).toBeNull();
  });
});

describe('login lockout', () => {
  test('security rules sent by the browser are ignored', async () => {
    await fresh({ NEXT_PUBLIC_DEMO_MODE: '1' });
    const login = await import('@/app/api/auth/login/route');
    const sic = { tentativi: 1000, blocco: 0 };
    for (let i = 0; i < 4; i++) await login.POST(post('/api/auth/login', { email: ADMIN, password: 'sbagliata', sic }));
    const r = await login.POST(post('/api/auth/login', { email: ADMIN, password: 'demo', sic }));
    expect(r.status).toBe(423);
  });

  test('parallel wrong attempts cannot get past the limit', async () => {
    await fresh({ NEXT_PUBLIC_DEMO_MODE: '1' });
    const db = await import('@/lib/db');
    const slow = db.checkPassword;
    vi.spyOn(db, 'checkPassword').mockImplementation(async (...a) => { await new Promise((r) => setTimeout(r, 20)); return slow(...a); });
    const login = await import('@/app/api/auth/login/route');
    const res = await Promise.all(Array.from({ length: 20 }, () => login.POST(post('/api/auth/login', { email: ADMIN, password: 'sbagliata' }))));
    const checked = res.filter((r) => r.status === 401).length;
    expect(checked).toBeLessThanOrEqual(4);
    expect((await login.POST(post('/api/auth/login', { email: ADMIN, password: 'demo' }))).status).toBe(423);
  });

  test('the right password still works before the limit is reached', async () => {
    await fresh({ NEXT_PUBLIC_DEMO_MODE: '1' });
    const login = await import('@/app/api/auth/login/route');
    for (let i = 0; i < 3; i++) await login.POST(post('/api/auth/login', { email: ADMIN, password: 'sbagliata' }));
    expect((await login.POST(post('/api/auth/login', { email: ADMIN, password: 'demo' }))).status).toBe(200);
  });
});

describe('checkPassword', () => {
  test('with a database, a user without a stored hash cannot log in with "demo"', async () => {
    await fresh({ DATABASE_URL: 'postgres://u:p@example.invalid/db' });
    const { checkPassword } = await import('@/lib/db');
    expect(await checkPassword({ hash: null }, 'demo')).toBe(false);
  });

  test('without a database, demo users still use the password "demo"', async () => {
    await fresh({ NEXT_PUBLIC_DEMO_MODE: '1' });
    const { checkPassword } = await import('@/lib/db');
    expect(await checkPassword({ hash: null }, 'demo')).toBe(true);
    expect(await checkPassword({ hash: null }, 'altro')).toBe(false);
  });
});
