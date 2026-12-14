import "server-only";
import { and, desc, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { articoli, movimenti, ordini, staff } from "@/db/schema";

/** Dati e storico completo dei movimenti di un articolo di magazzino; null se non esiste o è un servizio. */
export async function schedaArticolo(codice: string) {
  const [articolo] = await db()
    .select()
    .from(articoli)
    .where(and(eq(articoli.codice, codice), ne(articoli.tipo, "Servizio")));
  if (!articolo) return null;

  const elenco = await db()
    .select({ id: movimenti.id, quando: movimenti.creatoIl, delta: movimenti.delta, causale: movimenti.causale, chi: staff.nome, ordine: ordini.codice })
    .from(movimenti)
    .innerJoin(staff, eq(staff.id, movimenti.staffId))
    .leftJoin(ordini, eq(ordini.id, movimenti.ordineId))
    .where(eq(movimenti.articoloCodice, codice))
    .orderBy(desc(movimenti.id));

  const entrate = elenco.reduce((tot, m) => (m.delta > 0 ? tot + m.delta : tot), 0);
  const uscite = elenco.reduce((tot, m) => (m.delta < 0 ? tot - m.delta : tot), 0);
  return { articolo, movimenti: elenco, entrate, uscite };
}
