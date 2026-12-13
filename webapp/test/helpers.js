/* Test helpers: an in-memory cookie jar standing in for next/headers, and request builders. */
import { vi } from 'vitest';

export const jar = new Map();

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name, value) => { jar.set(name, value); },
    delete: (name) => { jar.delete(name); },
  }),
}));

export function post(url, body, headers = {}) {
  return new Request(`http://localhost:3000${url}`, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
}

export function put(url, body, headers = {}) {
  return new Request(`http://localhost:3000${url}`, {
    method: 'PUT', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
}

/* Fresh modules per test so env (DEMO, SESSION_SECRET, DATABASE_URL) and in-memory state reset. */
export async function fresh(env = {}) {
  vi.resetModules();
  vi.unstubAllEnvs();
  for (const [k, v] of Object.entries(env)) vi.stubEnv(k, v);
  jar.clear();
  delete globalThis.__nbgMem;
  delete globalThis.__nbgSess;
}
