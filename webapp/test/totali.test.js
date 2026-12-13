import { beforeEach, describe, expect, test } from 'vitest';
import { IVA, seed, totals } from '@/lib/core';
import { setS } from '@/lib/store';

describe('totals', () => {
  beforeEach(() => {
    const s = seed();
    s.catalog = {
      PC: { c: 'PC', n: 'PC', t: 'finito', costo: 500, p: [1000, 900, 800] },
      CAN: { c: 'CAN', n: 'Canone', t: 'canone', costo: 0, p: [50, 45, 40] },
    };
    setS(s);
  });

  test('applies the price list, discount and 22% VAT to one-off items', () => {
    const t = totals({ listino: 'Aziende A', righe: [{ code: 'PC', qty: 2, sc: 10 }] });
    expect(t.one).toBeCloseTo(1620);
    expect(t.iva).toBeCloseTo(1620 * IVA);
    expect(t.tot).toBeCloseTo(1620 * 1.22);
    expect(t.cost).toBe(1000);
    expect(t.lordo).toBe(1800);
  });

  test('keeps recurring items out of the one-off total and VAT', () => {
    const t = totals({ listino: 'Privati', righe: [{ code: 'CAN', qty: 3, sc: 0 }] });
    expect(t.mon).toBe(150);
    expect(t.one).toBe(0);
    expect(t.tot).toBe(0);
    expect(t.marg).toBe(0);
  });
});
