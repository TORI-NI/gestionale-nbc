import { defineConfig } from "vitest/config";

// Separato da vite.config.ts: questi test non hanno bisogno del runtime Cloudflare.
export default defineConfig({ test: { include: ["lib/**/*.test.ts"] } });
