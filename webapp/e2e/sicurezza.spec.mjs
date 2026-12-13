import { expect, test } from '@playwright/test';

test.describe('security seen from outside', () => {
  test('four wrong passwords lock the account, then even the right one is refused', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Accedi al gestionale' }).first().click();
    const email = page.getByRole('textbox', { name: 'Email' });
    const pwd = page.getByRole('textbox', { name: 'Password' });
    await email.fill('l.verdi@nbcomputers.it');
    for (let i = 1; i <= 3; i++) {
      await pwd.fill('sbagliata');
      await page.getByRole('button', { name: 'Accedi', exact: true }).click();
      await expect(page.getByText(`Tentativo ${i} di 4`)).toBeVisible();
    }
    await pwd.fill('sbagliata');
    await page.getByRole('button', { name: 'Accedi', exact: true }).click();
    await expect(page.getByText(/account bloccato per 15 minuti/)).toBeVisible();
    await pwd.fill('demo');
    await page.getByRole('button', { name: 'Accedi', exact: true }).click();
    await expect(page.getByText(/Account bloccato fino alle/)).toBeVisible();
  });

  test('public APIs refuse a site that is not authorised', async ({ request }) => {
    const headers = { origin: 'https://sito-estraneo.example' };
    const cand = await request.post('/api/pubblico/candidature', { headers, data: { nome: 'Test', email: 't@esempio.it', privacy: true } });
    expect(cand.status()).toBe(403);
    const ass = await request.post('/api/pubblico/assistenza', { headers, data: { nome: 'Test', email: 't@esempio.it' } });
    expect(ass.status()).toBe(403);
  });

  test('staff APIs refuse anonymous callers', async ({ request }) => {
    for (const url of ['/api/accessi', '/api/commercialista', '/api/lavoro/candidature', '/api/assistenza']) {
      expect((await request.get(url)).status(), url).toBe(403);
    }
    expect((await request.post('/api/auth/switch', { data: { id: 'nb' } })).status()).toBe(401);
  });

  test('pages are served with the security headers', async ({ request }) => {
    const res = await request.get('/');
    const h = res.headers();
    expect(h['x-frame-options']).toBe('DENY');
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(h['x-powered-by']).toBeUndefined();
  });
});
