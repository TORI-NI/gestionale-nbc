"use server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { articoli, richiesteAcquisto } from "@/db/schema";
import { RUOLI_ACQUISTO, type StatoAcquisto } from "@/lib/dominio";
import { Avviso, avvisa, cifre, esegui, facoltativo, idRiga, intero, prossimo, testo } from "./esegui";
import { muovi } from "./magazzino";

const SCHEDA = "/inventario?tab=acquisti";

type Richiesta = typeof richiesteAcquisto.$inferSelect;

/** Passa la richiesta allo stato successivo solo se è ancora in quello atteso: due clic insieme non la fanno avanzare due volte. */
async function avanza(tx: Tx, id: number, da: StatoAcquisto, campi: Partial<typeof richiesteAcquisto.$inferInsert>): Promise<Richiesta> {
  const [r] = await tx
    .update(richiesteAcquisto)
    .set({ ...campi, aggiornatoIl: new Date() })
    .where(and(eq(richiesteAcquisto.id, id), eq(richiesteAcquisto.stato, da)))
    .returning();
  if (!r) throw new Avviso("La richiesta è già stata aggiornata da qualcun altro: ricarica la pagina.");
  return r;
}

const nomeArticolo = async (tx: Tx, codice: string) => (await tx.select({ nome: articoli.nome }).from(articoli).where(eq(articoli.codice, codice)))[0]?.nome ?? codice;

export async function richiediAcquisto(dati: FormData) {
  const schema = z.object({ codice: testo("Articolo", 60), qty: intero("Quantità", 1, 9999), nota: facoltativo(500) });
  return esegui(RUOLI_ACQUISTO.richiedi, schema, dati, async ({ tx, io, dati }) => {
    const [a] = await tx.select().from(articoli).where(eq(articoli.codice, dati.codice));
    if (!a) throw new Avviso(`Articolo ${dati.codice} non presente in catalogo.`);
    if (a.tipo === "Servizio") throw new Avviso("Un servizio non si acquista dal fornitore.");
    const codice = "RA-" + cifre(await prossimo(tx, "RA"), 3);
    await tx.insert(richiesteAcquisto).values({ codice, articoloCodice: a.codice, qty: dati.qty, nota: dati.nota, richiedenteId: io.id });
    await avvisa(tx, io, { ruoli: [...RUOLI_ACQUISTO.decidi] }, `${io.nome} chiede di acquistare ${dati.qty} × ${a.nome} (${codice})`, SCHEDA);
    return `Richiesta ${codice} inviata per l'approvazione`;
  });
}

export async function decidiAcquisto(dati: FormData) {
  const schema = z.object({ id: idRiga, esito: z.enum(["Approvata", "Rifiutata"]), motivo: facoltativo(500) });
  return esegui(RUOLI_ACQUISTO.decidi, schema, dati, async ({ tx, io, dati }) => {
    if (dati.esito === "Rifiutata" && !dati.motivo) throw new Avviso("Scrivi il motivo del rifiuto.");
    const r = await avanza(tx, dati.id, "In attesa", { stato: dati.esito, decisoDaId: io.id, motivo: dati.motivo });
    const esito = dati.esito.toLowerCase();
    const perche = dati.motivo ? `: ${dati.motivo}` : "";
    await avvisa(tx, io, { persone: [r.richiedenteId] }, `Richiesta di acquisto ${r.codice} ${esito} da ${io.nome}${perche}`, SCHEDA);
    return `Richiesta ${r.codice} ${esito}`;
  });
}

export async function segnaOrdinata(dati: FormData) {
  return esegui(RUOLI_ACQUISTO.ordina, z.object({ id: idRiga }), dati, async ({ tx, dati }) => {
    const r = await avanza(tx, dati.id, "Approvata", { stato: "Ordinata" });
    return `Richiesta ${r.codice}: ordinata al fornitore`;
  });
}

export async function segnaArrivato(dati: FormData) {
  const schema = z.object({ id: idRiga, qty: intero("Quantità ricevuta", 1, 9999) });
  return esegui(RUOLI_ACQUISTO.arrivo, schema, dati, async ({ tx, io, dati }) => {
    const r = await avanza(tx, dati.id, "Ordinata", { stato: "Arrivata", qtyArrivata: dati.qty });
    const a = await muovi(tx, io, r.articoloCodice, dati.qty, `Arrivo da richiesta ${r.codice}`);
    if (!a) throw new Avviso(`Articolo ${r.articoloCodice} non presente in catalogo.`);
    const mancano = r.qty - dati.qty;
    const testo = `${a.nome} di nuovo disponibile: arrivati ${dati.qty} pz (${r.codice}), ora in magazzino ${a.qty} pz`;
    await avvisa(tx, io, { ruoli: ["comm"] }, testo, "/preventivi");
    await avvisa(tx, io, { persone: [r.richiedenteId] }, testo, SCHEDA);
    return mancano > 0 ? `${a.nome}: +${dati.qty} pz (ne mancano ${mancano} rispetto alla richiesta)` : `${a.nome}: +${dati.qty} pz, ora ${a.qty} in magazzino`;
  });
}

