import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Unit and API-route tests. Route handlers run directly in Node; next/headers is mocked per test.
export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./', import.meta.url)) } },
  test: { include: ['test/**/*.test.js'], environment: 'node' },
});
