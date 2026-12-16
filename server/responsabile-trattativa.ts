"use server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { staff, trattative } from "@/db/schema";
import { Avviso, esegui, idRiga, salvaSeNonCambiato, versioneLetta } from "./esegui";

export async function assegnaResponsabileTrattativa(dati: FormData) {
  return esegui(["ceo"], z.object({ id: idRiga, responsabileId: idRiga, ...versioneLetta }), dati, async ({ tx, io, dati }) => {
    const [attuale] = await tx.select().from(trattative).where(eq(trattative.id, dati.id)).for("update");
    if (!attuale) throw new Avviso("Trattativa non trovata.");
    if (attuale.archiviatoIl) throw new Avviso("La trattativa è archiviata: ripristinala prima di modificarla.");
    const [destinatario] = await tx.select().from(staff).where(and(eq(staff.id, dati.responsabileId), eq(staff.attivo, true), inArray(staff.ruolo, ["ceo", "comm"]))).for("update");
    if (!destinatario) throw new Avviso("Seleziona un responsabile commerciale attivo.");
    if (attuale.responsabileId === destinatario.id) return "Responsabile invariato";
    await salvaSeNonCambiato(tx, io, trattative, eq(trattative.id, dati.id), dati, { responsabileId: destinatario.id }, { nome: `Trattativa «${attuale.titolo}»`, href: "/trattative" });
    return `Trattativa #${dati.id}: responsabile #${attuale.responsabileId} → ${destinatario.nome} (#${destinatario.id})`;
  });
}
