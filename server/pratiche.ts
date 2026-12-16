import "server-only";
import { and, eq, inArray, ne, notInArray } from "drizzle-orm";
import type { Tx } from "@/db";
import { type clienti, ordini, preventivi, trattative } from "@/db/schema";
import type { StatoPreventivo } from "@/lib/dominio";
import { Avviso } from "./esegui";

const PREVENTIVI_IN_CORSO: StatoPreventivo[] = ["In approvazione CEO", "Approvato", "Inviato"];

/**
 * Trattative, ordini e preventivi ancora aperti: finché ci sono, il cliente non si disattiva né si archivia.
 * Contano anche quelli archiviati: ripristinandoli tornerebbero aperti su un cliente chiuso.
 */
async function praticheAperte(tx: Tx, clienteId: number) {
  // una query alla volta: sono nella stessa transazione
  const tr = await tx.select().from(trattative).where(and(eq(trattative.clienteId, clienteId), notInArray(trattative.fase, ["vinta", "persa"])));
  const od = await tx.select().from(ordini).where(and(eq(ordini.clienteId, clienteId), ne(ordini.stato, "Pronto / Spedito")));
  const pv = await tx.select().from(preventivi).where(and(eq(preventivi.clienteId, clienteId), inArray(preventivi.stato, PREVENTIVI_IN_CORSO)));
  return [
    ...tr.map((t) => ({ testo: `trattativa «${t.titolo}»${t.archiviatoIl ? " (archiviata)" : ""}`, href: t.archiviatoIl ? "/trattative?tab=archiviate" : "/trattative" })),
    ...od.map((o) => ({ testo: `ordine ${o.codice} (${o.stato})`, href: `/ordini/${o.codice}` })),
    ...pv.map((p) => ({ testo: `preventivo ${p.codice} (${p.stato}${p.archiviatoIl ? ", archiviato" : ""})`, href: `/preventivi/${p.codice}` })),
  ];
}

export async function richiediSenzaPratiche(tx: Tx, c: typeof clienti.$inferSelect, per: "disattivare" | "archiviare") {
  const aperte = await praticheAperte(tx, c.id);
  if (!aperte.length) return;
  throw new Avviso(`${c.nome} ha ancora pratiche aperte: ${aperte.map((a) => a.testo).join(", ")}. Chiudile prima di ${per} il cliente.`, [], {
    href: aperte[0].href,
    testo: "Apri la prima",
  });
}
