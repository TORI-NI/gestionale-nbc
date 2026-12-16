import "server-only";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cacheForRequest } from "vinext/cache";
import { type Db, db } from "@/db";
import { staff } from "@/db/schema";
import { sessioneInattiva } from "./attivita";
import { leggiSessione } from "./auth";
import { type Sezione, puoVedere } from "./dominio";

export type Persona = typeof staff.$inferSelect;

/**
 * Chi sta facendo la richiesta, oppure null. La sessione dice solo chi è; ruolo e stato
 * attivo si rileggono ogni volta dal database, così una disattivazione vale da subito.
 * Dopo 20 minuti senza attività la sessione non vale più (#63), anche se la pagina era chiusa.
 */
export async function trovaPersona(conn: Db): Promise<Persona | null> {
  const utente = (await leggiSessione())?.user;
  if (!utente) return null;
  if (await sessioneInattiva(utente.id)) return null;
  const [persona] = await conn
    .select()
    .from(staff)
    .where(and(eq(staff.authUserId, utente.id), eq(staff.attivo, true)));
  return persona ?? null;
}

/**
 * Una lettura per richiesta. Qui `cache` di React non è sicuro: tiene in una variabile globale il render in corso,
 * e se Cloudflare interrompe una richiesta per limite di CPU quella variabile resta impostata. Da lì in poi una
 * route potrebbe ricevere la persona della richiesta interrotta, con i suoi permessi.
 */
const personaCorrente = cacheForRequest(() => trovaPersona(db()));

/** Da chiamare in ogni pagina: il layout da solo non basta a proteggere i dati. */
export async function richiediPersona(sezione?: Sezione): Promise<Persona> {
  const io = await personaCorrente();
  if (!io) redirect("/accedi");
  if (sezione && !puoVedere(io.ruolo, sezione)) redirect("/");
  return io;
}
