import { afterEach, describe, expect, test, vi } from 'vitest';
import { superaLimite } from '@/lib/limite';
import { ipDi } from '@/lib/pubblico';

const req = (headers) => new Request('http://localhost/api/pubblico/candidature', { method: 'POST', headers });

describe('ipDi', () => {
  afterEach(() => vi.unstubAllEnvs());

  test('changing the client-chosen first x-forwarded-for entry does not change the address', () => {
    const a = ipDi(req({ 'x-forwarded-for': '1.1.1.1, 9.9.9.9' }));
    const b = ipDi(req({ 'x-forwarded-for': '2.2.2.2, 9.9.9.9' }));
    expect(a).toBe('9.9.9.9');
    expect(b).toBe(a);
  });

  test('a configured proxy header wins (e.g. Cloudflare)', () => {
    vi.stubEnv('NBG_IP_HEADER', 'cf-connecting-ip');
    expect(ipDi(req({ 'cf-connecting-ip': '5.5.5.5', 'x-forwarded-for': '1.1.1.1' }))).toBe('5.5.5.5');
  });

  test('falls back to x-real-ip and then to a fixed label', () => {
    expect(ipDi(req({ 'x-real-ip': '7.7.7.7' }))).toBe('7.7.7.7');
    expect(ipDi(req({}))).toBe('locale');
  });
});

describe('superaLimite', () => {
  test('allows up to the maximum within the window, then refuses', () => {
    const store = new Map();
    for (let i = 0; i < 5; i++) expect(superaLimite(store, 'x', 5, 60000)).toBe(false);
    expect(superaLimite(store, 'x', 5, 60000)).toBe(true);
    expect(superaLimite(store, 'y', 5, 60000)).toBe(false);
  });

  test('frees the slot once the window has passed', () => {
    vi.useFakeTimers();
    const store = new Map();
    for (let i = 0; i < 5; i++) superaLimite(store, 'x', 5, 60000);
    vi.advanceTimersByTime(60001);
    expect(superaLimite(store, 'x', 5, 60000)).toBe(false);
    vi.useRealTimers();
  });

  test('memory stays bounded when an attacker sends many different addresses', () => {
    const store = new Map();
    for (let i = 0; i < 20000; i++) superaLimite(store, `ip${i}`, 5, 60000);
    expect(store.size).toBeLessThanOrEqual(10000);
  });
});
