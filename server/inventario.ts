"use server";
import { and, inArray, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { articoli } from "@/db/schema";
import { giorno, oggi } from "@/lib/formato";
import { Avviso, esegui, intero, testo } from "./esegui";
import { muovi } from "./magazzino";

const MAGAZZINO = ["ceo", "mag"] as const;
const MAX_ARTICOLI = 2000;

const righeConteggio = z
  .string()
  .transform((s, ctx) => {
    try {
      return JSON.parse(s);
    } catch {
      ctx.addIssue("Conteggio non valido");
      return z.NEVER;
    }
  })
  .pipe(
    z
      .array(z.object({ codice: testo("Articolo", 60), sistema: intero("Giacenza", 0, 99_999), contati: intero("Pezzi contati", 0, 99_999) }))
      .min(1, "Nessun articolo contato")
      .max(MAX_ARTICOLI)
      .refine((r) => new Set(r.map((x) => x.codice)).size === r.length, "Lo stesso articolo compare due volte"),
  );

/**
 * Conferma l'inventario fisico in una sola transazione: o si correggono tutte le differenze o nessuna.
 * `sistema` è la giacenza mostrata quando è iniziato il conteggio: se nel frattempo è cambiata, si ferma tutto.
 */
export async function confermaInventarioFisico(dati: FormData) {
  return esegui(MAGAZZINO, z.object({ righe: righeConteggio }), dati, async ({ tx, io, dati: { righe } }) => {
    // un solo inventario fisico alla volta
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('inventario-fisico'))`);
    const attuali = await tx
      .select({ codice: articoli.codice, nome: articoli.nome, qty: articoli.qty })
      .from(articoli)
      .where(and(inArray(articoli.codice, righe.map((r) => r.codice)), ne(articoli.tipo, "Servizio")))
      .for("update");
    const perCodice = new Map(attuali.map((a) => [a.codice, a]));

    const mancante = righe.find((r) => !perCodice.has(r.codice));
    if (mancante) throw new Avviso(`Articolo ${mancante.codice} non presente in magazzino.`);

    const cambiati = righe.flatMap((r) => {
      const a = perCodice.get(r.codice)!;
      return a.qty === r.sistema ? [] : [`${a.nome} (era ${r.sistema}, ora ${a.qty})`];
    });
    if (cambiati.length) throw new Avviso(`Durante il conteggio è cambiata la giacenza di: ${cambiati.join(", ")}. Ricarica la pagina e ricontrolla questi articoli.`);

    const causale = `Inventario fisico del ${giorno(oggi())}`;
    const differenze = righe.filter((r) => r.contati !== r.sistema);
    for (const r of differenze) await muovi(tx, io, r.codice, r.contati - r.sistema, causale);

    if (!differenze.length) return "Nessuna differenza: le giacenze erano già corrette";
    return { messaggio: `Inventario fisico confermato: ${differenze.length} ${differenze.length === 1 ? "articolo corretto" : "articoli corretti"}`, vai: "/inventario?tab=movimenti" };
  });
}
