import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Separato da vite.config.ts: questi test non hanno bisogno del runtime Cloudflare.
// I test in server/ eseguono le azioni vere su un Postgres in memoria (PGlite).
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/vuoto.ts", import.meta.url)),
    },
  },
  test: { include: ["lib/**/*.test.ts", "server/**/*.test.ts"] },
});
