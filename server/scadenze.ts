import "server-only";
import { and, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { notifiche, preventivi } from "@/db/schema";
import { oggi } from "@/lib/formato";
import { statoScadenza, testoAvviso } from "@/lib/scadenze";
import type { Persona } from "@/lib/sessione";

const DA_AVVISARE = new Set(["In scadenza", "Scaduto"]);

/**
 * Genera gli alert di scadenza per i preventivi di questa persona (#37). Gira quando la persona usa il gestionale,
 * quindi non serve un programma pianificato; ogni passaggio di stato viene notificato una volta sola.
 */
export async function controllaScadenze(io: Persona) {
  const miei = await db()
    .select()
    .from(preventivi)
    .where(and(eq(preventivi.responsabileId, io.id), ne(preventivi.stato, "Accettato"), isNotNull(preventivi.scadenza), isNull(preventivi.archiviatoIl)));
  const giorno = oggi();
  for (const p of miei) {
    const s = statoScadenza(p, giorno);
    if (!DA_AVVISARE.has(s.stato) || p.avvisoScadenza === s.stato) continue;
    // aggiornamento condizionato: se due pagine controllano insieme, la notifica parte una volta sola
    const [preso] = await db()
      .update(preventivi)
      .set({ avvisoScadenza: s.stato })
      .where(and(eq(preventivi.id, p.id), ne(preventivi.avvisoScadenza, s.stato)))
      .returning({ id: preventivi.id });
    if (preso) await db().insert(notifiche).values({ staffId: io.id, testo: testoAvviso(p.codice, s), href: `/preventivi/${p.codice}` });
  }
}
