import "server-only";
import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { ordini } from "@/db/schema";
import { formatoCodicePubblico, vistaPubblica } from "@/lib/link-cliente";

/**
 * #106: l'ordine visto dal cliente, solo con il codice segreto giusto.
 * Codice sbagliato, mancante o link mai creato: null, sempre la stessa risposta, così non si capisce se l'ordine esiste.
 */
export async function ordinePubblico(conn: Pick<Db, "query">, codice: string, segreto: string) {
  if (!formatoCodicePubblico(segreto)) return null;
  const o = await conn.query.ordini.findFirst({
    where: and(eq(ordini.codice, codice), eq(ordini.codicePubblico, segreto)),
    with: { cliente: true },
  });
  return o ? vistaPubblica(o) : null;
}
