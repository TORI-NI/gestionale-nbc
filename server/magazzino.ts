import "server-only";
import { and, eq, gte, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { articoli, movimenti } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { avvisa } from "./esegui";

/**
 * Cambia la giacenza e registra il movimento; non fa mai scendere sotto zero (restituisce undefined).
 * Quando l'articolo entra sotto scorta avvisa Commerciale e CEO, una volta sola: non a ogni pezzo in meno.
 */
export async function muovi(tx: Tx, io: Persona, codice: string, delta: number, causale: string, ordineId?: number) {
  const [a] = await tx
    .update(articoli)
    .set({ qty: sql`${articoli.qty} + ${delta}` })
    .where(and(eq(articoli.codice, codice), gte(sql`${articoli.qty} + ${delta}`, 0)))
    .returning();
  if (!a) return a;
  await tx.insert(movimenti).values({ articoloCodice: codice, delta, causale, ordineId, staffId: io.id });
  const entraSottoScorta = a.qty <= a.soglia && a.qty - delta > a.soglia;
  if (entraSottoScorta) {
    const testo = `Sotto scorta: ${a.nome}, rimasti ${a.qty} pz (soglia ${a.soglia})`;
    // il Commerciale non vede l'inventario: lo porta dove promette i pezzi ai clienti
    await avvisa(tx, io, { ruoli: ["comm"] }, testo, "/preventivi");
    await avvisa(tx, io, { ruoli: ["ceo"] }, testo, "/inventario");
  }
  return a;
}
