"use server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { salvataggiFermati, staff } from "@/db/schema";
import { puoGestireSalvataggi } from "@/lib/salvataggi";
import { Avviso, avvisa, esegui, idRiga, testo } from "./esegui";

/** #62: il CEO, o chi ha la sua delega, risponde ai due colleghi e chiude l'avviso per tutti. */
export async function rispondiSalvataggio(dati: FormData) {
  return esegui(["ceo", "amm"], z.object({ id: idRiga, risposta: testo("Risposta", 1000) }), dati, async ({ tx, io, dati }) => {
    if (!puoGestireSalvataggi(io)) throw new Avviso("Solo il CEO, o chi ha la sua delega, può rispondere.");
    const [f] = await tx
      .update(salvataggiFermati)
      .set({ risposta: dati.risposta, gestitoIl: new Date(), gestitoDaId: io.id })
      .where(and(eq(salvataggiFermati.id, dati.id), isNull(salvataggiFermati.gestitoIl)))
      .returning();
    if (!f) throw new Avviso("Questo avviso è già stato gestito: ricarica la pagina.");
    const persone = [f.primoId, f.secondoId].filter((p): p is number => p !== null);
    await avvisa(tx, io, { persone }, `${io.nome} su ${f.scheda}: ${dati.risposta}`, f.href);
    return `Risposta inviata su ${f.scheda}`;
  });
}

/** Solo il CEO dà o toglie la delega, e solo a persone dell'Amministrazione. */
export async function impostaDelegaSalvataggi(dati: FormData) {
  const schema = z.object({ id: idRiga, delega: z.stringbool() });
  return esegui(["ceo"], schema, dati, async ({ tx, dati }) => {
    const [p] = await tx
      .update(staff)
      .set({ delegaSalvataggi: dati.delega })
      .where(and(eq(staff.id, dati.id), eq(staff.ruolo, "amm")))
      .returning();
    if (!p) throw new Avviso("La delega si dà solo a una persona dell'Amministrazione.");
    return `${p.nome}: delega per i salvataggi fermati ${p.delegaSalvataggi ? "data" : "tolta"}`;
  });
}
