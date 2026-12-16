import "server-only";
import { and, asc, eq, isNull, notInArray } from "drizzle-orm";
import { db } from "@/db";
import { clienti, trattative } from "@/db/schema";
import type { Persona } from "@/lib/sessione";

/**
 * Trattative a cui chi crea un preventivo può collegarlo: aperte, non archiviate e sue (il CEO le vede tutte).
 * Con un cliente indicato, solo quelle di quel cliente.
 */
export function trattativeAperte(io: Persona, clienteId?: number) {
  return db()
    .select({ id: trattative.id, titolo: trattative.titolo, clienteId: trattative.clienteId })
    .from(trattative)
    .innerJoin(clienti, eq(clienti.id, trattative.clienteId))
    .where(
      and(
        isNull(trattative.archiviatoIl),
        notInArray(trattative.fase, ["vinta", "persa"]),
        io.ruolo === "ceo" ? undefined : eq(trattative.responsabileId, io.id),
        clienteId ? eq(trattative.clienteId, clienteId) : undefined,
      ),
    )
    .orderBy(asc(clienti.nome), asc(trattative.titolo));
}
