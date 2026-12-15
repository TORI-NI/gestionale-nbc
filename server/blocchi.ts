import "server-only";
import { and, eq, inArray, isNotNull, lt, ne, notInArray, or, sql } from "drizzle-orm";
import type { Db } from "@/db";
import { blocchiAccesso, notifiche, registroAccessi, staff } from "@/db/schema";
import { type Blocco, type EsitoAccesso, INTERVALLO_RICHIESTE_MS, bloccoAttivo, dopoErrore } from "@/lib/accessi";
import type { Ruolo } from "@/lib/dominio";

/**
 * Tentativi, blocchi e registro degli accessi (#63). Funzioni di servizio, non azioni:
 * le chiamano le azioni in `accesso.ts` e `aziendale.ts` dopo i loro controlli.
 */

/** Chi può sbloccare gli account e riceve le richieste: chi gestisce già gli account del personale. */
export const AMMINISTRATORI: readonly Ruolo[] = ["ceo", "amm"];

export const personaDaEmail = async (conn: Db, email: string) =>
  (await conn.select().from(staff).where(sql`lower(${staff.email}) = ${email.toLowerCase()}`))[0];

export async function registraAccesso(conn: Db, voce: { email: string; staffId?: number | null; esito: EsitoAccesso; nota?: string; ip?: string }) {
  try {
    await conn.insert(registroAccessi).values({ ...voce, email: voce.email.toLowerCase(), staffId: voce.staffId ?? null, ip: (voce.ip ?? "").slice(0, 64) });
  } catch (e) {
    // il registro non deve mai impedire di entrare o di uscire
    console.error("Registro accessi non aggiornato", e);
  }
}

export async function bloccoCorrente(conn: Db, email: string, ora = new Date()): Promise<Blocco> {
  const [s] = await conn.select().from(blocchiAccesso).where(eq(blocchiAccesso.email, email));
  return bloccoAttivo(s, ora);
}

/** Conta una password sbagliata e applica le regole 1 e 2. Una riga per email, bloccata durante l'aggiornamento. */
export async function contaErrore(conn: Db, email: string, ora = new Date()): Promise<Blocco> {
  const blocco = await conn.transaction(async (tx) => {
    await tx.insert(blocchiAccesso).values({ email }).onConflictDoNothing();
    const [s] = await tx.select().from(blocchiAccesso).where(eq(blocchiAccesso.email, email)).for("update");
    // un altro tentativo nello stesso istante potrebbe aver già bloccato l'account
    const gia = bloccoAttivo(s, ora);
    if (gia !== "libero") return gia;
    const { stato, blocco } = dopoErrore(s, ora);
    await tx
      .update(blocchiAccesso)
      .set({ ...stato, aggiornatoIl: ora, ...(blocco === "permanente" && { bloccatoIl: ora }) }).where(eq(blocchiAccesso.email, email));
    return blocco;
  });
  await pulisci(conn, ora);
  return blocco;
}

/** Accesso riuscito: i tentativi ripartono da zero. */
export const azzeraTentativi = (conn: Db, email: string) =>
  conn.delete(blocchiAccesso).where(and(eq(blocchiAccesso.email, email), eq(blocchiAccesso.bloccatoPermanente, false)));

/**
 * Indirizzi che non sono del personale: le righe servono solo a dare la stessa risposta a tutti,
 * dopo un giorno si possono togliere.
 */
async function pulisci(conn: Db, ora: Date) {
  const ieri = new Date(ora.getTime() - 86_400_000);
  await conn
    .delete(blocchiAccesso)
    .where(and(lt(blocchiAccesso.aggiornatoIl, ieri), notInArray(blocchiAccesso.email, conn.select({ email: sql<string>`lower(${staff.email})` }).from(staff))))
    .catch((e) => console.error("Pulizia blocchi non riuscita", e));
}

/** Registra la richiesta di sblocco se l'account è bloccato per sempre e non ne ha fatta un'altra negli ultimi 15 minuti. */
export async function registraRichiesta(conn: Db, email: string, ora = new Date()) {
  const limite = new Date(ora.getTime() - INTERVALLO_RICHIESTE_MS);
  const aggiornate = await conn
    .update(blocchiAccesso)
    .set({ sbloccoRichiestoIl: ora, aggiornatoIl: ora })
    .where(
      and(
        eq(blocchiAccesso.email, email),
        eq(blocchiAccesso.bloccatoPermanente, true),
        or(sql`${blocchiAccesso.sbloccoRichiestoIl} is null`, lt(blocchiAccesso.sbloccoRichiestoIl, limite)),
      ),
    )
    .returning({ email: blocchiAccesso.email });
  return aggiornate.length > 0;
}

/** Toglie il blocco solo se l'utente ha chiesto lo sblocco; false se non c'era niente da sbloccare. */
export async function togliBlocco(conn: Db, email: string) {
  const tolti = await conn
    .delete(blocchiAccesso)
    .where(and(eq(blocchiAccesso.email, email), eq(blocchiAccesso.bloccatoPermanente, true), isNotNull(blocchiAccesso.sbloccoRichiestoIl)))
    .returning({ email: blocchiAccesso.email });
  return tolti.length > 0;
}

/** Notifica nel gestionale per gli amministratori attivi (non la persona bloccata). Restituisce chi l'ha ricevuta. */
export async function avvisaAmministratori(conn: Db, escluso: number, testo: string, href: string) {
  const destinatari = await conn
    .select({ id: staff.id, nome: staff.nome, email: staff.email })
    .from(staff)
    .where(and(eq(staff.attivo, true), inArray(staff.ruolo, [...AMMINISTRATORI]), ne(staff.id, escluso)));
  if (destinatari.length) await conn.insert(notifiche).values(destinatari.map((d) => ({ staffId: d.id, testo, href })));
  return destinatari;
}

/** Account bloccati in modo permanente, con la persona del personale a cui appartengono. */
export const accountBloccati = (conn: Db) =>
  conn
    .select({ persona: staff, blocco: blocchiAccesso })
    .from(blocchiAccesso)
    .innerJoin(staff, sql`lower(${staff.email}) = ${blocchiAccesso.email}`)
    .where(eq(blocchiAccesso.bloccatoPermanente, true))
    .orderBy(sql`${blocchiAccesso.sbloccoRichiestoIl} desc nulls last`, staff.nome);
