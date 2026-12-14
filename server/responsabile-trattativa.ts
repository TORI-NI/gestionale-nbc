"use server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { staff, trattative } from "@/db/schema";
import { Avviso, esegui, idRiga } from "./esegui";

export async function assegnaResponsabileTrattativa(dati: FormData) {
  return esegui(["ceo"], z.object({ id: idRiga, responsabileId: idRiga }), dati, async ({ tx, dati }) => {
    const [attuale] = await tx.select().from(trattative).where(eq(trattative.id, dati.id)).for("update");
    if (!attuale) throw new Avviso("Trattativa non trovata.");
    const [destinatario] = await tx.select().from(staff).where(and(eq(staff.id, dati.responsabileId), eq(staff.attivo, true), inArray(staff.ruolo, ["ceo", "comm"]))).for("update");
    if (!destinatario) throw new Avviso("Seleziona un responsabile commerciale attivo.");
    if (attuale.responsabileId === destinatario.id) return "Responsabile invariato";
    await tx.update(trattative).set({ responsabileId: destinatario.id }).where(eq(trattative.id, dati.id));
    return `Trattativa #${dati.id}: responsabile #${attuale.responsabileId} → ${destinatario.nome} (#${destinatario.id})`;
  });
}
