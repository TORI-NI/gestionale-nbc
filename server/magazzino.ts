import "server-only";
import { and, desc, eq, gt, gte, inArray, isNull, like, ne, or, sql } from "drizzle-orm";
import type { Db, Tx } from "@/db";
import { articoli, movimenti, ordineRighe, ordini } from "@/db/schema";
import { CENTRALE, CODICI_MAGAZZINO, type CodiceMagazzino, MAGAZZINI, nomeMagazzino } from "@/lib/dominio";
import { causaleIn, giacenzePerMagazzino, magazzinoDi } from "@/lib/magazzini";
import type { Persona } from "@/lib/sessione";
import { Avviso, avvisa } from "./esegui";

/** Causali delle correzioni a mano: non sono merce arrivata o uscita davvero (server/schede.ts). */
export const GIACENZA_INIZIALE = "Giacenza iniziale";
export const RETTIFICA = "Rettifica manuale";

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
    await avvisa(tx, io, { ruoli: ["ceo"] }, testo, `/inventario/${encodeURIComponent(codice)}`);
  }
  return a;
}

/* ---------- Magazzini collegati al Centrale (#76) ---------- */

const TRASFERIMENTO = "Trasferimento";

/** Giacenza di ogni magazzino per gli articoli indicati, calcolata dai movimenti con il codice del magazzino. */
export async function giacenzeMagazzini(conn: Tx | Db, codici: string[]) {
  if (!codici.length) return new Map<string, Map<CodiceMagazzino, number>>();
  const [arts, movs] = await Promise.all([
    conn.select({ codice: articoli.codice, qty: articoli.qty }).from(articoli).where(inArray(articoli.codice, codici)),
    conn
      .select({ codice: movimenti.articoloCodice, delta: movimenti.delta, causale: movimenti.causale })
      .from(movimenti)
      .where(and(inArray(movimenti.articoloCodice, codici), like(movimenti.causale, "[%"))),
  ]);
  return new Map(arts.map((a) => [a.codice, giacenzePerMagazzino(a.qty, movs.filter((m) => m.codice === a.codice))]));
}

/** Magazzino di ogni ordine: quello dell'ultimo trasferimento fatto per l'ordine, altrimenti il Centrale. */
export async function magazziniOrdini(conn: Tx | Db, ordineIds: number[]) {
  const dove = new Map<number, CodiceMagazzino>();
  if (!ordineIds.length) return dove;
  const arrivi = await conn
    .select({ ordineId: movimenti.ordineId, causale: movimenti.causale })
    .from(movimenti)
    .where(and(inArray(movimenti.ordineId, ordineIds), gt(movimenti.delta, 0), like(movimenti.causale, `%${TRASFERIMENTO} da %`)))
    .orderBy(desc(movimenti.id));
  for (const a of arrivi) if (a.ordineId && !dove.has(a.ordineId)) dove.set(a.ordineId, magazzinoDi(a.causale));
  return dove;
}

/** Articoli che un magazzino può contenere: non i servizi e non quelli in archivio. */
export const IN_CATALOGO = and(ne(articoli.tipo, "Servizio"), eq(articoli.attivo, true))!;

/**
 * La stessa giacenza di `giacenzePerMagazzino`, ma calcolata dal database: serve per filtrare, contare e sommare
 * senza leggere tutti gli articoli. `segnati` va unita agli articoli con una left join sul codice.
 */
export function giacenzaIn(conn: Tx | Db, magazzino: CodiceMagazzino) {
  const codici = magazzino === CENTRALE ? CODICI_MAGAZZINO.filter((c) => c !== CENTRALE) : [magazzino];
  const segnati = conn
    .select({ codice: movimenti.articoloCodice, pezzi: sql<number>`sum(${movimenti.delta})`.as("pezzi") })
    .from(movimenti)
    .where(or(...codici.map((c) => like(movimenti.causale, `[${c}]%`))))
    .groupBy(movimenti.articoloCodice)
    .as("segnati");
  const pezzi = sql<number>`coalesce(${segnati.pezzi}, 0)`;
  return { segnati, qui: magazzino === CENTRALE ? sql<number>`(${articoli.qty} - ${pezzi})` : pezzi };
}

/** Pezzi che servono agli ordini ancora da preparare, nel magazzino di ciascun ordine: magazzino → codice → pezzi. */
export async function fabbisogno(conn: Tx | Db) {
  const righe = await conn
    .select({ ordineId: ordineRighe.ordineId, codice: articoli.codice, qty: ordineRighe.qty })
    .from(ordineRighe)
    .innerJoin(ordini, eq(ordini.id, ordineRighe.ordineId))
    .innerJoin(articoli, eq(articoli.codice, ordineRighe.articoloCodice))
    .where(and(isNull(ordini.prelevatoIl), IN_CATALOGO));
  const dove = await magazziniOrdini(conn, [...new Set(righe.map((r) => r.ordineId))]);
  const servono = new Map<CodiceMagazzino, Map<string, number>>(CODICI_MAGAZZINO.map((m) => [m, new Map()]));
  for (const r of righe) {
    const qui = servono.get(dove.get(r.ordineId) ?? CENTRALE)!;
    qui.set(r.codice, (qui.get(r.codice) ?? 0) + r.qty);
  }
  return servono;
}

/** Quanti pezzi mancano in un magazzino per preparare i suoi ordini, solo per gli articoli che mancano davvero. */
export async function mancantiIn(conn: Tx | Db, magazzino: CodiceMagazzino, servono: ReadonlyMap<string, number>) {
  const giacenze = await giacenzeMagazzini(conn, [...servono.keys()]);
  return new Map([...servono].flatMap(([codice, n]) => {
    const mancano = n - (giacenze.get(codice)?.get(magazzino) ?? 0);
    return mancano > 0 ? [[codice, mancano] as const] : [];
  }));
}

const somma = (m: ReadonlyMap<string, number>) => [...m.values()].reduce((a, b) => a + b, 0);

/** I numeri di un magazzino: cosa contiene, quanto vale e se basta agli ordini da preparare lì. */
export async function riepilogoMagazzino(conn: Tx | Db, codice: CodiceMagazzino, servono: ReadonlyMap<string, number>) {
  const { segnati, qui } = giacenzaIn(conn, codice);
  const [[conti], mancanti] = await Promise.all([
    conn
      .select({
        articoli: sql<number>`count(*) filter (where ${qui} > 0)`.mapWith(Number),
        pezzi: sql<number>`coalesce(sum(${qui}), 0)`.mapWith(Number),
        valore: sql<number>`coalesce(sum(${qui} * ${articoli.costo}), 0)`.mapWith(Number),
      })
      .from(articoli)
      .leftJoin(segnati, eq(segnati.codice, articoli.codice))
      .where(IN_CATALOGO),
    mancantiIn(conn, codice, servono),
  ]);
  return { magazzino: MAGAZZINI.find((m) => m.codice === codice)!, ...conti, servono: somma(servono), mancano: somma(mancanti) };
}

/**
 * Sposta pezzi tra due magazzini: due movimenti, uno in uscita e uno in entrata. Il totale non cambia,
 * quindi articoli.qty e gli avvisi di scorta restano come sono. Rifiutato se nella partenza non bastano.
 */
export async function trasferisci(tx: Tx, io: Persona, codice: string, qty: number, da: CodiceMagazzino, a: CodiceMagazzino, ordine?: { id: number; codice: string }) {
  if (da === a) throw new Avviso("Scegli due magazzini diversi.");
  // un trasferimento alla volta per articolo: due uscite contemporanee non possono superare la giacenza
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"magazzino:" + codice}))`);
  const presenti = (await giacenzeMagazzini(tx, [codice])).get(codice)?.get(da);
  if (presenti === undefined) throw new Avviso(`Articolo ${codice} non presente in catalogo.`);
  if (presenti < qty) throw new Avviso(`${nomeMagazzino(da)} ha solo ${presenti} pz di ${codice}.`);
  const per = ordine ? ` per ${ordine.codice}` : "";
  await tx.insert(movimenti).values([
    { articoloCodice: codice, delta: -qty, causale: causaleIn(da, `${TRASFERIMENTO} a ${a}${per}`), ordineId: ordine?.id, staffId: io.id },
    { articoloCodice: codice, delta: qty, causale: causaleIn(a, `${TRASFERIMENTO} da ${da}${per}`), ordineId: ordine?.id, staffId: io.id },
  ]);
}
