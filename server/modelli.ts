import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Tx } from "@/db";
import { articoli, modelliPreventivo, modelloRighe, preventivi, preventivoRighe } from "@/db/schema";
import type { Persona } from "@/lib/sessione";
import { Avviso, annota } from "./esegui";

/** Prefisso del valore «modello» nel modulo Nuovo preventivo: `m-12` = modello salvato con id 12. */
export const PREFISSO_MODELLO = "m-";

/**
 * Salva le voci di un preventivo come modello riutilizzabile (#70).
 * Si copiano articolo, quantità e sconto; prezzi e descrizioni si leggono dal listino quando il modello si usa.
 * Le voci personalizzate non sono a listino: si salvano per intero.
 */
export async function salvaComeModello(tx: Tx, io: Persona, r: { preventivoId: number; nome: string; descrizione: string }) {
  const [p] = await tx.select().from(preventivi).where(eq(preventivi.id, r.preventivoId));
  if (!p) throw new Avviso("Preventivo non trovato.");
  const righe = await tx.select().from(preventivoRighe).where(eq(preventivoRighe.preventivoId, p.id)).orderBy(asc(preventivoRighe.id));
  if (!righe.length) throw new Avviso("Il preventivo non ha voci: non c'è niente da salvare come modello.");

  const nome = r.nome.trim();
  const [doppio] = await tx.select({ id: modelliPreventivo.id }).from(modelliPreventivo).where(sql`lower(${modelliPreventivo.nome}) = lower(${nome})`);
  if (doppio) throw new Avviso(`Esiste già un modello chiamato «${nome}»: scegli un altro nome.`);

  const [m] = await tx.insert(modelliPreventivo).values({ nome, descrizione: r.descrizione.trim(), creatoDa: io.id }).returning();
  await tx.insert(modelloRighe).values(righe.map(({ articoloCodice, servizio, descrizione, prezzo, costo, qty, sconto }) => ({ modelloId: m.id, articoloCodice, qty, sconto, ...(!articoloCodice && { servizio, descrizione, prezzo, costo }) })));
  await annota(tx, io, { preventivoId: p.id }, `Salvato come modello «${nome}» (${righe.length} ${righe.length === 1 ? "voce" : "voci"})`);
  return { id: m.id, nome, voci: righe.length };
}

/**
 * Voci pronte da inserire in un nuovo preventivo, con descrizione e prezzi del listino attuale.
 * Gli articoli archiviati non si possono più offrire: vengono saltati e restituiti in `saltati`.
 */
export async function vociDaModello(tx: Tx, modelloId: number) {
  const [m] = await tx.select().from(modelliPreventivo).where(eq(modelliPreventivo.id, modelloId));
  if (!m) throw new Avviso("Modello non trovato: forse è stato eliminato. Ricarica la pagina.");
  const righe = await tx.select().from(modelloRighe).where(eq(modelloRighe.modelloId, m.id)).orderBy(asc(modelloRighe.id));
  const codici = righe.flatMap((v) => v.articoloCodice ?? []);
  const catalogo = codici.length ? await tx.select().from(articoli).where(inArray(articoli.codice, codici)) : [];
  const voci = [];
  const saltati: string[] = [];
  for (const { articoloCodice, servizio, descrizione, prezzo, costo, qty, sconto } of righe) {
    if (!articoloCodice) {
      voci.push({ articoloCodice, servizio, descrizione, prezzo, costo, qty, sconto });
      continue;
    }
    const a = catalogo.find((x) => x.codice === articoloCodice);
    if (!a || !a.attivo) {
      saltati.push(articoloCodice);
      continue;
    }
    voci.push({ articoloCodice: a.codice, descrizione: a.nome, prezzo: a.prezzo, costo: a.costo, qty, sconto });
  }
  return { modello: m, voci, saltati };
}

/** Elimina un modello: può farlo chi l'ha creato o il CEO. I preventivi già fatti non cambiano. */
export async function eliminaModello(tx: Tx, io: Persona, modelloId: number) {
  const [m] = await tx.select().from(modelliPreventivo).where(eq(modelliPreventivo.id, modelloId)).for("update");
  if (!m) throw new Avviso("Modello non trovato.");
  if (m.creatoDa !== io.id && io.ruolo !== "ceo") throw new Avviso("Solo chi ha creato il modello o il CEO può eliminarlo.");
  await tx.delete(modelliPreventivo).where(and(eq(modelliPreventivo.id, m.id)));
  return m.nome;
}
