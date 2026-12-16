import "server-only";
import { and, desc, eq, ne, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { articoli, movimenti, ordini, staff } from "@/db/schema";
import { normalizzaEan } from "@/lib/ean";
import { sfoglia } from "@/lib/pagine";

/** Dati di un articolo di magazzino con una pagina dei suoi movimenti; null se non esiste o è un servizio. */
export async function schedaArticolo(codice: string, pagina?: string) {
  const articolo = await db().query.articoli.findFirst({
    where: and(eq(articoli.codice, codice), ne(articoli.tipo, "Servizio")),
    with: { archiviatoDa: { columns: { nome: true } } },
  });
  if (!articolo) return null;

  const suoi = eq(movimenti.articoloCodice, codice);
  const [elenco, [totali]] = await Promise.all([
    sfoglia(pagina, db().$count(movimenti, suoi), (limite, salta) =>
      db()
        .select({ id: movimenti.id, quando: movimenti.creatoIl, delta: movimenti.delta, causale: movimenti.causale, chi: staff.nome, ordine: ordini.codice })
        .from(movimenti)
        .innerJoin(staff, eq(staff.id, movimenti.staffId))
        .leftJoin(ordini, eq(ordini.id, movimenti.ordineId))
        .where(suoi)
        .orderBy(desc(movimenti.id))
        .limit(limite)
        .offset(salta),
    ),
    db()
      .select({
        entrate: sql<number>`coalesce(sum(${movimenti.delta}) filter (where ${movimenti.delta} > 0), 0)`.mapWith(Number),
        uscite: sql<number>`coalesce(-sum(${movimenti.delta}) filter (where ${movimenti.delta} < 0), 0)`.mapWith(Number),
      })
      .from(movimenti)
      .where(suoi),
  ]);
  return { articolo, movimenti: elenco, ...totali };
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
