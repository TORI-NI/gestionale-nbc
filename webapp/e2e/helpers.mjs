import { expect } from '@playwright/test';

/* Fails the test on any uncaught error in the page. */
export function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/* Quick demo login from the home page with the given demo user button label (e.g. "N. Bartoli"). */
export async function quickLogin(page, who) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Accedi al gestionale' }).first().click();
  await page.getByRole('button', { name: new RegExp(`^${who}`) }).click();
  await expect(page.getByText(`Benvenuto, ${who}`)).toBeVisible();
}

/* Sidebar entry by its label; a trailing counter badge (e.g. "Spedizioni e tracking 1") is ignored. */
export async function openSection(page, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  await page.getByRole('button', { name: new RegExp(`^${esc}( \\d+)?$`) }).first().click();
}
