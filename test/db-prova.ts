import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "@/db/schema";
import type { Ruolo } from "@/lib/dominio";

const CARTELLA = new URL("../db/migrazioni/", import.meta.url);

/** Database vuoto in memoria con tutte le migrazioni del progetto applicate, come su Neon. */
export async function creaDbProva() {
  const client = new PGlite();
  for (const file of readdirSync(CARTELLA).filter((f) => f.endsWith(".sql")).sort()) {
    for (const istruzione of readFileSync(new URL(file, CARTELLA), "utf8").split("--> statement-breakpoint")) {
      if (istruzione.trim()) await client.exec(istruzione);
    }
  }
  return drizzle({ client, schema });
}

export type DbProva = Awaited<ReturnType<typeof creaDbProva>>;

export async function aggiungiPersona(db: DbProva, nome: string, ruolo: Ruolo) {
  const [p] = await db
    .insert(schema.staff)
    .values({ nome, ruolo, qualifica: ruolo, email: `${nome.replace(/\W/g, "").toLowerCase()}@prova.example`, assuntoIl: "2024-01-01", contratto: "Prova" })
    .returning();
  return p;
}
