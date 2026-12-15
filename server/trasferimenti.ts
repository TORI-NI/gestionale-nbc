"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { ordini } from "@/db/schema";
import { CODICI_MAGAZZINO, nomeMagazzino } from "@/lib/dominio";
import { Avviso, annota, esegui, facoltativo, intero, testo } from "./esegui";
import { trasferisci } from "./magazzino";

/** Pezzi da un magazzino a un altro (#76); con un ordine, i pezzi aspettano lì il prelievo per l'assemblaggio. */
export async function trasferisciPezzi(dati: FormData) {
  const schema = z.object({
    codice: testo("Articolo", 40),
    qty: intero("Quantità", 1, 9999),
    da: z.enum(CODICI_MAGAZZINO),
    a: z.enum(CODICI_MAGAZZINO),
    ordine: facoltativo(20),
  });
  return esegui(["ceo", "mag"], schema, dati, async ({ tx, io, dati }) => {
    const [o] = dati.ordine ? await tx.select().from(ordini).where(eq(ordini.codice, dati.ordine.toUpperCase())) : [];
    if (dati.ordine && !o) throw new Avviso(`Ordine ${dati.ordine} non trovato.`);
    if (o?.prelevatoIl) throw new Avviso(`I pezzi di ${o.codice} sono già stati prelevati.`);
    await trasferisci(tx, io, dati.codice, dati.qty, dati.da, dati.a, o);
    const testoFatto = `${dati.qty} pz di ${dati.codice} trasferiti da ${nomeMagazzino(dati.da)} a ${nomeMagazzino(dati.a)}`;
    if (o) await annota(tx, io, { ordineId: o.id }, testoFatto);
    return testoFatto;
  });
}
