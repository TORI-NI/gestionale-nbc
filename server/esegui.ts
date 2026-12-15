import "server-only";
import { type SQL, and, eq, inArray, isNull, notExists, sql } from "drizzle-orm";
import type { PgColumn, PgTable, PgUpdateSetSource } from "drizzle-orm/pg-core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { type Db, type Tx, apriDb } from "@/db";
import { contatori, logAttivita, notifiche, salvataggiFermati, staff, storico } from "@/db/schema";
import { RUOLI, type Ruolo } from "@/lib/dominio";
import type { Esito } from "@/lib/esito";
import { istante } from "@/lib/formato";
import { type Persona, trovaPersona } from "@/lib/sessione";

type Destinatari = { ruoli?: Ruolo[]; persone?: number[]; tutti?: true };
type Notifica = { a: Destinatari; testo: string; href: string; unaVolta?: boolean };

/**
 * Errore previsto: il messaggio viene mostrato così com'è a chi usa l'app.
 * `notifica` e `dopo` partono anche se l'operazione viene annullata (es. ordine bloccato per pezzi mancanti).
 */
export class Avviso extends Error {
  constructor(
    messaggio: string,
    readonly notifica: Notifica[] = [],
    readonly link?: Esito["link"],
    readonly dopo?: (conn: Db) => Promise<unknown>,
  ) {
    super(messaggio);
  }
}

type Riuscita = string | Omit<Esito, "ok">;

export const TUTTI = RUOLI;

async function prepara<S extends z.ZodType>(ruoli: readonly Ruolo[], schema: S, dati: FormData) {
  const conn = apriDb();
  const io = await trovaPersona(conn);
  if (!io) throw new Avviso("Sessione scaduta: accedi di nuovo.");
  if (!ruoli.includes(io.ruolo)) throw new Avviso("Il tuo ruolo non può eseguire questa operazione.");
  const letto = schema.safeParse(Object.fromEntries(dati));
  if (!letto.success) throw new Avviso(letto.error.issues[0].message);
  return { conn, io, dati: letto.data as z.output<S> };
}

async function rispondi(lavoro: () => Promise<Riuscita>): Promise<Esito> {
  try {
    const r = await lavoro();
    revalidatePath("/", "layout");
    return typeof r === "string" ? { ok: true, messaggio: r } : { ok: true, ...r };
  } catch (e) {
    if (e instanceof Avviso) return { ok: false, messaggio: e.message, ...(e.link && { link: e.link }) };
    console.error(e);
    return { ok: false, messaggio: "Qualcosa è andato storto. Nessuna modifica è stata salvata." };
  }
}

/** Scrive solo il riepilogo dell'operazione, mai i dati inviati o i segreti. */
async function registraAttivita(tx: Tx, io: Persona, risultato: Riuscita) {
  const azione = (typeof risultato === "string" ? risultato : risultato.messaggio)?.trim();
  if (azione) {
    await tx.insert(logAttivita).values({
      staffId: io.id,
      nome: io.nome,
      ruolo: io.ruolo,
      azione,
    });
  }
}

/** Azione su dati: verifica persona, ruolo e campi, poi esegue tutto in una transazione. */
export const esegui = <S extends z.ZodType>(
  ruoli: readonly Ruolo[],
  schema: S,
  dati: FormData,
  fn: (c: { tx: Tx; io: Persona; dati: z.output<S> }) => Promise<Riuscita>,
) =>
  rispondi(async () => {
    const c = await prepara(ruoli, schema, dati);
    try {
      return await c.conn.transaction(async (tx) => {
        const risultato = await fn({ tx, io: c.io, dati: c.dati });
        await registraAttivita(tx, c.io, risultato);
        return risultato;
      });
    } catch (e) {
      // La transazione è già annullata: le notifiche vanno scritte a parte.
      if (e instanceof Avviso) {
        for (const n of e.notifica) {
          await avvisa(c.conn, c.io, n.a, n.testo, n.href, { unaVolta: n.unaVolta });
        }
        await e.dopo?.(c.conn);
      }
      throw e;
    }
  });

/** Come `esegui`, ma senza transazione: per le azioni che chiamano anche Neon Auth. */
export const eseguiEsterno = <S extends z.ZodType>(
  ruoli: readonly Ruolo[],
  schema: S,
  dati: FormData,
  fn: (c: { conn: Db; io: Persona; dati: z.output<S> }) => Promise<Riuscita>,
) =>
  rispondi(async () => {
    const c = await prepara(ruoli, schema, dati);
    const risultato = await fn(c);
    try {
      await c.conn.insert(logAttivita).values({
        staffId: c.io.id,
        nome: c.io.nome,
        ruolo: c.io.ruolo,
        azione: (typeof risultato === "string" ? risultato : risultato.messaggio)?.trim() ?? "",
      });
    } catch (e) {
      // Un errore del registro non deve annullare un'operazione esterna già completata.
      console.error("Registrazione attività non riuscita", e);
    }
    return risultato;
  });

/* ---------- Campi dei moduli ---------- */

export const testo = (nome: string, max = 200) =>
  z.string({ error: `${nome}: campo obbligatorio` }).trim().min(1, `${nome}: campo obbligatorio`).max(max, `${nome}: massimo ${max} caratteri`);
export const facoltativo = (max = 200) => z.string().trim().max(max, `Massimo ${max} caratteri`).default("");
export const email = z.string().trim().toLowerCase().pipe(z.email("Indirizzo email non valido"));
export const idRiga = z.coerce.number().int().positive();
export const intero = (nome: string, min: number, max: number) =>
  z.coerce.number({ error: `${nome}: numero non valido` }).int(`${nome}: serve un numero intero`).min(min, `${nome}: minimo ${min}`).max(max, `${nome}: massimo ${max}`);
export const importo = (nome: string) => z.coerce.number({ error: `${nome}: importo non valido` }).min(0, `${nome}: non può essere negativo`).max(9_999_999);
export const data = (nome: string) => z.iso.date(`${nome}: data non valida`);

/* ---------- Operazioni comuni ---------- */

/** Numero progressivo senza buchi: se la transazione fallisce, il numero torna disponibile. */
export async function prossimo(tx: Tx, chiave: string): Promise<number> {
  const [r] = await tx
    .insert(contatori)
    .values({ chiave, valore: 1 })
    .onConflictDoUpdate({ target: contatori.chiave, set: { valore: sql`${contatori.valore} + 1` } })
    .returning();
  return r.valore;
}
export const cifre = (n: number, quante: number) => String(n).padStart(quante, "0");

export const annota = (tx: Tx, io: Persona, dove: { clienteId: number } | { preventivoId: number } | { ordineId: number }, testo: string) =>
  tx.insert(storico).values({ ...dove, testo, autore: io.nome });

/**
 * Avvisa persone precise o tutti quelli con un certo ruolo, escluso chi ha compiuto l'azione.
 * Con `unaVolta` salta chi ha già lo stesso avviso non letto.
 */
export async function avvisa(tx: Tx | Db, io: Persona, a: Destinatari, testo: string, href: string, { unaVolta = false } = {}) {
  const attive = await tx
    .select({ id: staff.id })
    .from(staff)
    .where(
      and(
        eq(staff.attivo, true),
        a.ruoli ? inArray(staff.ruolo, a.ruoli) : undefined,
        a.persone ? inArray(staff.id, a.persone) : undefined,
        unaVolta
          ? notExists(
              tx
                .select()
                .from(notifiche)
                .where(and(eq(notifiche.staffId, staff.id), eq(notifiche.testo, testo), isNull(notifiche.lettaIl))),
            )
          : undefined,
      ),
    );
  const destinatari = attive.filter((p) => p.id !== io.id);
  if (destinatari.length) await tx.insert(notifiche).values(destinatari.map((p) => ({ staffId: p.id, testo, href })));
}

/* ---------- Salvataggi contemporanei (#62) ---------- */

/** Chi riceve l'avviso quando un salvataggio viene fermato: solo l'amministrazione, non i colleghi coinvolti. */
export const AMMINISTRATORI: Ruolo[] = ["ceo", "amm"];

export const SCHEDA_CAMBIATA = "Questa scheda è stata modificata nel frattempo. Ricarica la pagina e ripeti la modifica.";

/**
 * Campi nascosti dei moduli di modifica: `aggiornatoIl` letto all'apertura della scheda e,
 * solo per l'avviso all'amministratore, i nomi dei campi che la persona ha toccato.
 */
export const versioneLetta = {
  aggiornatoIl: z.iso.datetime({ offset: true, error: "La pagina non è aggiornata: ricaricala e ripeti la modifica." }).transform((v) => new Date(v)),
  cambiati: facoltativo(1000),
};

type ConVersione = PgTable & { aggiornatoIl: PgColumn; aggiornatoDaId: PgColumn };

/**
 * Salva solo se nessun altro ha salvato la scheda dopo che è stata aperta (`aggiornatoIl` ancora uguale):
 * nessuna sovrascrittura silenziosa. Altrimenti non cambia nulla, chiede di ricaricare e avvisa l'amministrazione.
 * Un salvataggio alla volta: il secondo aspetta il primo e poi trova la versione cambiata.
 */
export async function salvaSeNonCambiato<T extends ConVersione>(
  tx: Tx,
  io: Persona,
  tabella: T,
  dove: SQL | undefined,
  letta: { aggiornatoIl: Date; cambiati: string },
  campi: PgUpdateSetSource<T>,
  scheda: { nome: string; href: string },
) {
  const firma = {
    // sempre dopo la versione precedente, anche con due salvataggi nello stesso millisecondo
    aggiornatoIl: sql`greatest(now(), ${tabella.aggiornatoIl} + interval '1 millisecond')`,
    aggiornatoDaId: io.id,
  };
  const salvate = await tx
    .update(tabella)
    .set({ ...campi, ...firma } as PgUpdateSetSource<T>)
    .where(and(dove, eq(tabella.aggiornatoIl, letta.aggiornatoIl)))
    .returning({ salvata: sql<number>`1` });
  if (salvate.length) return;

  const [ora] = (await tx
    .select({ il: tabella.aggiornatoIl, daId: tabella.aggiornatoDaId })
    .from(tabella as PgTable)
    .where(dove)) as { il: Date; daId: number | null }[];
  if (!ora) throw new Avviso("Scheda non trovata: forse è stata eliminata. Ricarica la pagina.");
  const [primo] = ora.daId ? await tx.select({ nome: staff.nome }).from(staff).where(eq(staff.id, ora.daId)) : [];
  const testo =
    `Salvataggio fermato su ${scheda.nome}: ${primo?.nome ?? "un'altra persona"} aveva già salvato (${istante(ora.il)}), ` +
    `${io.nome} ha provato a salvare dopo (${istante(new Date())})` +
    (letta.cambiati ? ` cambiando ${letta.cambiati.replaceAll(",", ", ")}.` : ".");
  // la transazione si annulla: il salvataggio fermato si registra a parte, per la risposta del CEO
  const registra = async (conn: Db) => {
    const [f] = await conn
      .insert(salvataggiFermati)
      .values({ scheda: scheda.nome, href: scheda.href, primoId: ora.daId, primoIl: ora.il, secondoId: io.id, campi: letta.cambiati })
      .returning({ id: salvataggiFermati.id });
    await avvisa(conn, io, { ruoli: AMMINISTRATORI }, testo, `/log#salvataggio-${f.id}`);
  };
  throw new Avviso(SCHEDA_CAMBIATA, [], { href: scheda.href, testo: "Ricarica" }, registra);
}
