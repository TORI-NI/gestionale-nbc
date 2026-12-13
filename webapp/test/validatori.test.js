import { describe, expect, test } from 'vitest';
import { cfOk, mailOk, pivaOk, sdiOk } from '@/lib/core';

describe('pivaOk', () => {
  test('accepts a valid Italian VAT number, with or without spaces', () => {
    expect(pivaOk('12345678903')).toBe(true);
    expect(pivaOk('123 456 789 03')).toBe(true);
  });
  test('rejects a wrong check digit, wrong length, letters and empty input', () => {
    expect(pivaOk('12345678901')).toBe(false);
    expect(pivaOk('1234567890')).toBe(false);
    expect(pivaOk('1234567890A')).toBe(false);
    expect(pivaOk('')).toBe(false);
    expect(pivaOk(null)).toBe(false);
  });
});

describe('cfOk', () => {
  test('accepts a 16-character tax code and an 11-digit company code', () => {
    expect(cfOk('RSSMRA85T10A562S')).toBe(true);
    expect(cfOk('rssmra85t10a562s')).toBe(true);
    expect(cfOk('12345678903')).toBe(true);
  });
  test('rejects malformed codes', () => {
    expect(cfOk('RSSMRA85T10A562')).toBe(false);
    expect(cfOk('1234567890')).toBe(false);
    expect(cfOk('')).toBe(false);
  });
});

describe('sdiOk and mailOk', () => {
  test('SDI code is 7 alphanumeric characters', () => {
    expect(sdiOk('M5UXCR1')).toBe(true);
    expect(sdiOk('m5uxcr1')).toBe(true);
    expect(sdiOk('M5UXCR')).toBe(false);
    expect(sdiOk('M5UXC-1')).toBe(false);
  });
  test('email needs a local part, a domain and a TLD', () => {
    expect(mailOk('mario@esempio.it')).toBe(true);
    expect(mailOk('mario@esempio')).toBe(false);
    expect(mailOk('mario esempio.it')).toBe(false);
    expect(mailOk('')).toBe(false);
  });
});
