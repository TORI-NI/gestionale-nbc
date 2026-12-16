import "server-only";
import { and, desc, eq, ne, or } from "drizzle-orm";
import { db } from "@/db";
import { articoli, movimenti, ordini, staff } from "@/db/schema";
import { normalizzaEan } from "@/lib/ean";

/** Dati e storico completo dei movimenti di un articolo di magazzino; null se non esiste o è un servizio. */
export async function schedaArticolo(codice: string) {
  const articolo = await db().query.articoli.findFirst({
    where: and(eq(articoli.codice, codice), ne(articoli.tipo, "Servizio")),
    with: { archiviatoDa: { columns: { nome: true } } },
  });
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

/** Articolo letto dal lettore di codici a barre: per EAN o, in alternativa, per codice interno. */
export async function articoloDaScansione(letto: string) {
  const valore = normalizzaEan(letto).toUpperCase();
  if (!valore) return null;
  const [a] = await db()
    .select({ codice: articoli.codice })
    .from(articoli)
    .where(or(eq(articoli.ean, valore), eq(articoli.codice, valore)))
    .limit(1);
  return a ?? null;
}
