import { expect, test } from '@playwright/test';
import { openSection, quickLogin, watchErrors } from './helpers.mjs';

/* Simulated integrations (issue #4): each one must respond visibly in the demo and never break the page. */
test.describe('simulated integrations', () => {
  let errors;
  test.beforeEach(async ({ page }) => {
    errors = watchErrors(page);
    await quickLogin(page, 'N. Bartoli');
  });
  test.afterEach(() => expect(errors).toEqual([]));

  test('couriers: pulling tracking updates moves the open shipments forward', async ({ page }) => {
    await openSection(page, 'Spedizioni e tracking');
    await page.locator('#btn-webhook').click();
    await expect(page.getByText(/\d+ spedizioni aggiornate dai corrieri/)).toBeVisible();
  });

  test('OCR: with no supplier delivery waiting it explains what to do instead of failing', async ({ page }) => {
    // the OCR reading with a real delivery is covered step by step by the guided demo
    await openSection(page, 'Integrazioni');
    await page.getByRole('button', { name: 'Automazioni' }).click();
    await page.getByRole('button', { name: 'Prova OCR' }).click();
    await expect(page.getByText('Nessun arrivo da leggere: crea prima un ordine al fornitore')).toBeVisible();
  });

  test('AI phone line: dictated data creates the customer card and the request', async ({ page }) => {
    await openSection(page, 'Integrazioni');
    await page.getByRole('button', { name: 'Automazioni' }).click();
    await page.getByRole('button', { name: 'Prova la dettatura' }).click();
    await expect(page.locator('form[role="dialog"][aria-label^="AI vocale"]')).toBeVisible();
    await page.locator('#btn-voce').click();
    await expect(page.getByText('Scheda e richiesta create dalla telefonata')).toBeVisible();
  });

  test('ERP and SFTP/EDI: sync and file sending are logged', async ({ page }) => {
    await openSection(page, 'Integrazioni');
    await page.getByRole('button', { name: 'Automazioni' }).click();
    // both modules are off in the demo: the administrator switches them on first
    // the switch is a styled label around a hidden checkbox: click it like a user does
    for (const name of ['Sincronizzazione ERP/CRM', 'Integrazione SFTP/EDI']) {
      await page.locator(`label.sw[title="${name}"]`).click();
      await expect(page.getByRole('checkbox', { name })).toBeChecked();
    }
    await page.getByRole('button', { name: 'Sincronizza ora' }).click();
    await expect(page.getByText('Sincronizzazione completata')).toBeVisible();
    await page.getByRole('button', { name: 'Invia un file di prova' }).click();
    await expect(page.getByText('File inviato via SFTP')).toBeVisible();
  });

  test('printers: a network printer can be connected', async ({ page }) => {
    await openSection(page, 'Impostazioni');
    await page.getByRole('button', { name: 'Stampanti e dispositivi' }).click();
    await page.getByRole('button', { name: 'Rete (IP)' }).click();
    await page.getByLabel('Nome').fill('Stampante test e2e');
    await page.locator('#btn-salvaprn').click();
    await expect(page.getByText('Stampante collegata')).toBeVisible();
    await expect(page.getByText('Stampante test e2e').first()).toBeVisible();
  });
});
