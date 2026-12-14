import "server-only";
import { and, eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { cache } from "react";
import { type Db, db } from "@/db";
import { staff } from "@/db/schema";
import { auth } from "./auth";
import { type Sezione, puoVedere } from "./dominio";

export type Persona = typeof staff.$inferSelect;

/**
 * Chi sta facendo la richiesta, oppure null. La sessione dice solo chi è; ruolo e stato
 * attivo si rileggono ogni volta dal database, così una disattivazione vale da subito.
 */
export async function trovaPersona(conn: Db): Promise<Persona | null> {
  const { data } = await auth().getSession();
  if (!data?.user) return null;
  const [persona] = await conn
    .select()
    .from(staff)
    .where(and(eq(staff.authUserId, data.user.id), eq(staff.attivo, true)));
  return persona ?? null;
}

const personaCorrente = cache(() => trovaPersona(db()));

/** Da chiamare in ogni pagina: il layout da solo non basta a proteggere i dati. */
export async function richiediPersona(sezione?: Sezione): Promise<Persona> {
  const io = await personaCorrente();
  if (!io) redirect("/accedi");
  if (sezione && !puoVedere(io.ruolo, sezione)) redirect("/");
  return io;
}
