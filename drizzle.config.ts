import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// ENV_FILE=.env.produzione per migrare il branch pubblicato
const file = process.env.ENV_FILE ?? ".env.local";
if (existsSync(file)) process.loadEnvFile(file);

export default defineConfig({
  dialect: "postgresql",
  schema: "./db/schema.ts",
  out: "./db/migrazioni",
  // lo schema neon_auth appartiene a Neon: non va mai toccato dalle migrazioni
  schemaFilter: ["public"],
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED! },
});
