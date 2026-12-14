import { existsSync } from "node:fs";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../db/schema";

// ENV_FILE=.env.produzione per lavorare sul branch pubblicato invece che su quello di sviluppo
const file = process.env.ENV_FILE ?? ".env.local";
if (existsSync(file)) process.loadEnvFile(file);

export function richiesta(nome: string): string {
  const v = process.env[nome];
  if (!v) throw new Error(`Manca ${nome}: esegui "neon env pull".`);
  return v;
}

export function connetti() {
  // verify-full è già il comportamento attuale di pg: scriverlo evita l'avviso di deprecazione
  const url = richiesta("DATABASE_URL_UNPOOLED").replace("sslmode=require", "sslmode=verify-full");
  const pool = new pg.Pool({ connectionString: url, max: 1 });
  return { db: drizzle(pool, { schema }), pool, branch: process.env.NEON_BRANCH ?? "?" };
}
