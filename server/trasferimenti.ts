"use server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { articoli, ddt, ddtRighe, ordineRighe, ordini } from "@/db/schema";
import { CENTRALE, CODICI_MAGAZZINO, MAGAZZINI, nomeMagazzino } from "@/lib/dominio";
import { oggi } from "@/lib/formato";
import { Avviso, annota, cifre, esegui, facoltativo, intero, prossimo, testo } from "./esegui";
import { magazziniOrdini, trasferisci } from "./magazzino";

/** L'ordine indicato nel modulo, se c'è: deve esistere ed essere ancora da preparare. */
async function ordineDaPreparare(tx: Tx, codice: string) {
  if (!codice) return undefined;
  const [o] = await tx.select().from(ordini).where(eq(ordini.codice, codice.toUpperCase()));
  if (!o) throw new Avviso(`Ordine ${codice} non trovato.`);
  if (o.prelevatoIl) throw new Avviso(`I pezzi di ${o.codice} sono già stati prelevati.`);
  return o;
}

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
    const o = await ordineDaPreparare(tx, dati.ordine);
    await trasferisci(tx, io, dati.codice, dati.qty, dati.da, dati.a, o);
    const testoFatto = `${dati.qty} pz di ${dati.codice} trasferiti da ${nomeMagazzino(dati.da)} a ${nomeMagazzino(dati.a)}`;
    if (o) await annota(tx, io, { ordineId: o.id }, testoFatto);
    return testoFatto;
  });
}

/** DDT di trasferimento dal Centrale a un negozio (#75): con un ordine viaggiano tutti i suoi beni, altrimenti un articolo. */
export async function generaDdtTrasferimento(dati: FormData) {
  const schema = z.object({
    a: z.enum(CODICI_MAGAZZINO).refine((c) => c !== CENTRALE, "Scegli un negozio."),
    ordine: facoltativo(20),
    codice: facoltativo(40),
    qty: intero("Quantità", 1, 9999),
    colli: intero("Colli", 1, 999),
    peso: z.coerce.number({ error: "Peso: numero non valido" }).min(0).max(9999),
  });
  return esegui(["ceo", "mag"], schema, dati, async ({ tx, io, dati }) => {
    const o = await ordineDaPreparare(tx, dati.ordine);
    const negozio = MAGAZZINI.find((m) => m.codice === dati.a)!;
    let righe: { codice: string; descrizione: string; qty: number }[];
    if (o) {
      const dove = (await magazziniOrdini(tx, [o.id])).get(o.id) ?? CENTRALE;
      if (dove !== CENTRALE) throw new Avviso(`I pezzi di ${o.codice} sono già in ${nomeMagazzino(dove)}.`);
      righe = await tx
        .select({ codice: articoli.codice, descrizione: ordineRighe.descrizione, qty: ordineRighe.qty })
        .from(ordineRighe)
        .innerJoin(articoli, eq(articoli.codice, ordineRighe.articoloCodice))
        .where(and(eq(ordineRighe.ordineId, o.id), ne(articoli.tipo, "Servizio")))
        .orderBy(ordineRighe.id);
      if (!righe.length) throw new Avviso("L'ordine non contiene articoli di magazzino: non c'è niente da trasferire.");
    } else {
      if (!dati.codice) throw new Avviso("Scegli un articolo o indica un ordine.");
      const [art] = await tx.select().from(articoli).where(eq(articoli.codice, dati.codice));
      if (!art) throw new Avviso(`Articolo ${dati.codice} non trovato.`);
      righe = [{ codice: art.codice, descrizione: art.nome, qty: dati.qty }];
    }
    for (const r of righe) await trasferisci(tx, io, r.codice, r.qty, CENTRALE, negozio.codice, o);
    // stessa numerazione e stessa stampa dei DDT di vendita; ordine_id resta vuoto perché è unico per le vendite
    const anno = oggi().slice(0, 4);
    const numero = `DDT-${anno}-${cifre(await prossimo(tx, `DDT-${anno}`), 4)}`;
    const causale = `Trasferimento a ${negozio.nome}${o ? ` per ${o.codice}` : ""}`;
    const [d] = await tx.insert(ddt).values({ numero, data: oggi(), destinatario: negozio.nome, indirizzo: negozio.indirizzo, causale, colli: dati.colli, peso: dati.peso }).returning();
    await tx.insert(ddtRighe).values(righe.map((r) => ({ ddtId: d.id, descrizione: r.descrizione, qty: r.qty })));
    if (o) await annota(tx, io, { ordineId: o.id }, `Generato ${numero}: pezzi trasferiti a ${negozio.nome}`);
    return `${numero} generato`;
  });
}
