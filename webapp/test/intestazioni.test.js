import { describe, expect, test, vi } from 'vitest';

async function headersFor(nodeEnv) {
  vi.resetModules();
  vi.stubEnv('NODE_ENV', nodeEnv);
  const cfg = (await import('../next.config.mjs')).default;
  const [rule] = await cfg.headers();
  vi.unstubAllEnvs();
  return { source: rule.source, h: Object.fromEntries(rule.headers.map((x) => [x.key, x.value])) };
}

describe('security headers', () => {
  test('every page forbids framing, sniffing and foreign scripts', async () => {
    const { source, h } = await headersFor('production');
    expect(source).toBe('/:path*');
    expect(h['X-Frame-Options']).toBe('DENY');
    expect(h['X-Content-Type-Options']).toBe('nosniff');
    expect(h['Content-Security-Policy']).toContain("frame-ancestors 'none'");
    expect(h['Content-Security-Policy']).toContain("object-src 'none'");
    expect(h['Content-Security-Policy']).not.toContain('unsafe-eval');
    expect(h['Strict-Transport-Security']).toMatch(/max-age=\d+/);
  });

  test('development keeps hot reload working and skips HSTS on plain http', async () => {
    const { h } = await headersFor('development');
    expect(h['Content-Security-Policy']).toContain("'unsafe-eval'");
    expect(h['Strict-Transport-Security']).toBeUndefined();
  });
});
