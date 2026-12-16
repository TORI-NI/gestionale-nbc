"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { ordini } from "@/db/schema";
import { generaCodicePubblico } from "@/lib/link-cliente";
import { Avviso, annota, esegui, facoltativo, idRiga } from "./esegui";

// #106: chi parla con il cliente o spedisce l'ordine
const CON_IL_CLIENTE = ["ceo", "comm", "mag"] as const;

async function ordine(tx: Tx, id: number) {
  const [o] = await tx.select().from(ordini).where(eq(ordini.id, id)).for("update");
  if (!o) throw new Avviso("Ordine non trovato.");
  return o;
}

/** Crea il link per il cliente, se non c'è ancora. */
export async function creaLinkCliente(dati: FormData) {
  return esegui(CON_IL_CLIENTE, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const o = await ordine(tx, dati.id);
    if (o.codicePubblico) return `Il link per il cliente di ${o.codice} esiste già`;
    await tx.update(ordini).set({ codicePubblico: generaCodicePubblico() }).where(eq(ordini.id, o.id));
    await annota(tx, io, { ordineId: o.id }, "Creato il link per il cliente");
    return `Link per il cliente di ${o.codice} creato`;
  });
}

/** Nuovo codice segreto: il link vecchio smette subito di funzionare. */
export async function rigeneraLinkCliente(dati: FormData) {
  return esegui(CON_IL_CLIENTE, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const o = await ordine(tx, dati.id);
    await tx.update(ordini).set({ codicePubblico: generaCodicePubblico() }).where(eq(ordini.id, o.id));
    await annota(tx, io, { ordineId: o.id }, "Rigenerato il link per il cliente: quello vecchio non funziona più");
    return `Nuovo link per il cliente di ${o.codice}: quello vecchio non funziona più`;
  });
}

/** Nota che il cliente vede nella sua pagina; vuota = nessuna nota. */
export async function salvaNotaCliente(dati: FormData) {
  return esegui(CON_IL_CLIENTE, z.object({ id: idRiga, nota: facoltativo(500) }), dati, async ({ tx, io, dati }) => {
    const o = await ordine(tx, dati.id);
    if (o.notaCliente === dati.nota) return "Nessuna modifica alla nota per il cliente";
    await tx
      .update(ordini)
      .set({ notaCliente: dati.nota, notaClienteIl: dati.nota ? new Date() : null })
      .where(eq(ordini.id, o.id));
    await annota(tx, io, { ordineId: o.id }, dati.nota ? `Nota per il cliente: «${dati.nota}»` : "Tolta la nota per il cliente");
    return dati.nota ? "Nota per il cliente salvata" : "Nota per il cliente tolta";
  });
}
