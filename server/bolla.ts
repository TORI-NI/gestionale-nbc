"use server";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { type Db, type Tx, apriDb } from "@/db";
import { movimenti, ordineRighe, ordini, richiesteAcquisto } from "@/db/schema";
import { trovaPersona } from "@/lib/sessione";
import { Avviso, avvisa, esegui, intero, testo } from "./esegui";
import { muovi } from "./magazzino";

const MAGAZZINO = ["ceo", "mag"] as const;

/** Chi aspetta questi articoli (#74): righe d'ordine non ancora prelevate, dalla più vecchia, e richieste d'acquisto «Ordinata». */
async function attese(conn: Tx | Db, codici: string[]) {
  return Promise.all([
    conn
      .select({ codice: ordineRighe.articoloCodice, qty: ordineRighe.qty, nome: ordineRighe.descrizione, ordine: ordini.codice, tecnicoId: ordini.tecnicoId, mancante: ordineRighe.mancanteIl })
      .from(ordineRighe)
      .innerJoin(ordini, eq(ordini.id, ordineRighe.ordineId))
      .where(and(isNull(ordini.prelevatoIl), inArray(ordineRighe.articoloCodice, codici)))
      .orderBy(asc(ordini.creatoIl), asc(ordineRighe.id)),
    conn
      .select()
      .from(richiesteAcquisto)
      .where(and(eq(richiesteAcquisto.stato, "Ordinata"), inArray(richiesteAcquisto.articoloCodice, codici)))
      .orderBy(asc(richiesteAcquisto.creatoIl)),
  ]);
}

/** Sola lettura, per la bolla appena letta: per ogni articolo, a chi servono i pezzi. */
export async function chiAspetta(codici: string[]): Promise<Record<string, string[]>> {
  const elenco = z.array(z.string().max(60)).max(200).catch([]).parse(codici);
  const conn = apriDb();
  const io = await trovaPersona(conn);
  if (!io || !(MAGAZZINO as readonly string[]).includes(io.ruolo) || !elenco.length) return {};
  const [righe, richieste] = await attese(conn, elenco);
  const voci: Record<string, string[]> = {};
  const aggiungi = (codice: string, testo: string) => (voci[codice] ??= []).push(testo);
  for (const r of righe) if (r.codice) aggiungi(r.codice, `${r.ordine} · ${r.qty} pz${r.mancante ? " · in attesa pezzo" : ""}`);
  for (const r of richieste) aggiungi(r.articoloCodice, `${r.codice} · richiesta d'acquisto, ${r.qty} pz ordinati`);
  return voci;
}

const righeBolla = z
  .string()
  .transform((s, ctx) => {
    try {
      return JSON.parse(s);
    } catch {
      ctx.addIssue("Righe della bolla non valide");
      return z.NEVER;
    }
  })
  .pipe(z.array(z.object({ codice: testo("Articolo", 60), qty: intero("Quantità", 1, 9999) })).min(1).max(200));

// La lettura del documento è simulata nell'interfaccia; il carico in magazzino è reale.
export async function caricaBolla(dati: FormData) {
  return esegui(MAGAZZINO, z.object({ numero: testo("Numero bolla", 60), righe: righeBolla }), dati, async ({ tx, io, dati }) => {
    const causale = `Carico DDT fornitore ${dati.numero}`;
    // il blocco vale fino a fine transazione: due carichi della stessa bolla non passano insieme
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${causale}))`);
    const [giaCaricata] = await tx.select({ id: movimenti.id }).from(movimenti).where(eq(movimenti.causale, causale)).limit(1);
    if (giaCaricata) throw new Avviso(`La bolla ${dati.numero} è già stata caricata.`);
    let pezzi = 0;
    const arrivati = new Map<string, number>();
    for (const r of dati.righe) {
      if (!(await muovi(tx, io, r.codice, r.qty, causale))) throw new Avviso(`Articolo ${r.codice} non presente in catalogo.`);
      pezzi += r.qty;
      arrivati.set(r.codice, (arrivati.get(r.codice) ?? 0) + r.qty);
    }
    const [righe, richieste] = await attese(tx, [...arrivati.keys()]);
    // le richieste coperte dalla bolla passano ad «Arrivata», dalla più vecchia; l'ultima può essere parziale
    let chiuse = 0;
    for (const r of richieste) {
      const restano = arrivati.get(r.articoloCodice) ?? 0;
      if (!restano) continue;
      const qty = Math.min(r.qty, restano);
      arrivati.set(r.articoloCodice, restano - qty);
      await tx.update(richiesteAcquisto).set({ stato: "Arrivata", qtyArrivata: qty, aggiornatoIl: new Date() }).where(eq(richiesteAcquisto.id, r.id));
      chiuse++;
    }
    // avvisa il tecnico di ogni ordine fermo per un pezzo che è appena arrivato
    for (const r of righe) {
      if (r.mancante && r.tecnicoId) await avvisa(tx, io, { persone: [r.tecnicoId] }, `Arrivato con la bolla ${dati.numero}: ${r.nome} per ${r.ordine}`, `/ordini/${r.ordine}`);
    }
    return `Inventario aggiornato da scansione OCR (+${pezzi} pezzi${chiuse ? `, ${chiuse} richieste d'acquisto arrivate` : ""})`;
  });
}
