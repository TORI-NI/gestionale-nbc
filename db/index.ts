import "server-only";
import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { cache } from "react";
import * as schema from "./schema";

/**
 * Apre una connessione valida per la richiesta corrente. Su Workers le connessioni non si
 * possono condividere tra richieste: il pool vero lo tiene Hyperdrive. In locale si va diretti su Neon.
 */
export function apriDb() {
  const connectionString = (env as { HYPERDRIVE?: { connectionString: string } }).HYPERDRIVE?.connectionString ?? process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Database non configurato: manca HYPERDRIVE o DATABASE_URL.");
  return drizzle(new Pool({ connectionString, max: 4 }), { schema });
}

export type Db = ReturnType<typeof apriDb>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Connessione condivisa da tutti i componenti della stessa pagina. */
export const db = cache(apriDb);
