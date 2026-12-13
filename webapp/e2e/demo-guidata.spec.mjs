import { expect, test } from '@playwright/test';
import { quickLogin, watchErrors } from './helpers.mjs';

const STEPS = [
  'Il cliente chiama', 'Il responsabile prepara il preventivo', 'Ogni parte è dettagliata', "Lo sconto va all'amministratore",
  "L'amministratore decide con un commento", 'Il preventivo parte via email', "L'accettazione viene registrata", 'Il CRM trova i pezzi',
  'Trasferimenti con DDT scaricabile', 'Pezzo riservato: bloccato', 'Arriva la merce: OCR e smistamento', 'Il tecnico assembla',
  'Spedito con il corriere', 'Il corriere aggiorna da solo', '«Dove si trova il mio ordine?»', 'Trasmissione al commercialista',
  'Il titolare sceglie dove gira il CRM',
];

test('the guided demo runs the whole business flow, simulated integrations included, without errors', async ({ page }) => {
  const errors = watchErrors(page);
  await quickLogin(page, 'N. Bartoli');
  await page.getByRole('button', { name: 'Avvia la demo guidata' }).click();
  const tour = page.locator('#tour');
  for (const [i, title] of STEPS.entries()) {
    await expect(tour.locator('h3')).toHaveText(title);
    await expect(tour).toContainText(`Passo ${i + 1} di ${STEPS.length}`);
    if (title === 'Arriva la merce: OCR e smistamento') {
      // simulated OCR: the supplier delivery note opens with quantities already filled in
      const receipt = page.locator('form[role="dialog"]');
      await expect(receipt).toBeVisible();
      await expect(receipt.locator('input[type="number"]').first()).not.toHaveValue('');
    }
    if (title === '«Dove si trova il mio ordine?»') {
      // simulated AI phone line: finds the order, verifies identity, reads the courier tracking
      await expect(page.locator('#chat')).toContainText('spedito tramite DHL', { timeout: 15_000 });
      await expect(page.getByText('Verifica identità: superata')).toBeVisible();
      await expect(page.getByText(/Tracking Manager: DHL/)).toBeVisible();
    }
    if (i < STEPS.length - 1) await page.locator('#tour-next').click();
  }
  await tour.getByRole('button', { name: /Fine/ }).click();
  await expect(tour).toBeHidden();
  expect(errors).toEqual([]);
});
