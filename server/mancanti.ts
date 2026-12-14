"use server";
import { and, asc, eq, isNotNull } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { ordineRighe, ordini } from "@/db/schema";
import { AVVISI_MANCANTE, MOTIVI_MANCANTE, RUOLI_TASK_PEZZI } from "@/lib/dominio";
import { giorno } from "@/lib/formato";
import type { Persona } from "@/lib/sessione";
import { Avviso, annota, avvisa, data, esegui, facoltativo, idRiga, intero } from "./esegui";

// Pezzi mancanti in assemblaggio (#26): il tecnico li segnala, il magazzino indica quando arrivano.

const OFFICINA = ["ceo", "mag", "tec"] as const;
const MAGAZZINO = ["ceo", "mag"] as const;

/** Ordine e riga, con la stessa regola di sempre: un tecnico lavora solo sugli ordini assegnati a lui. */
async function riga(tx: Tx, io: Persona, id: number, rigaId: number) {
  const [o] = await tx.select().from(ordini).where(eq(ordini.id, id)).for("update");
  if (!o) throw new Avviso("Ordine non trovato.");
  if (io.ruolo === "tec" && o.tecnicoId !== io.id) throw new Avviso(`L'ordine ${o.codice} non è assegnato a te.`);
  if (o.stato === "Pronto / Spedito") throw new Avviso("L'ordine è già concluso.");
  const [r] = await tx.select().from(ordineRighe).where(and(eq(ordineRighe.id, rigaId), eq(ordineRighe.ordineId, o.id)));
  if (!r) throw new Avviso("Componente non trovato in questo ordine.");
  return { o, r };
}

const pezzi = (qty: number | null) => `${qty ?? 1} pz`;

export async function segnalaMancante(dati: FormData) {
  const schema = z.object({
    id: idRiga,
    rigaId: idRiga,
    motivo: z.enum(MOTIVI_MANCANTE, { error: "Scegli il motivo" }),
    qty: intero("Quantità mancante", 1, 9999),
    avvisa: z.enum(Object.keys(AVVISI_MANCANTE) as [keyof typeof AVVISI_MANCANTE], { error: "Scegli chi avvisare" }),
    nota: facoltativo(500),
  });
  return esegui(OFFICINA, schema, dati, async ({ tx, io, dati }) => {
    const { o, r } = await riga(tx, io, dati.id, dati.rigaId);
    if (r.mancanteIl) throw new Avviso(`${r.descrizione} è già segnalato come mancante.`);
    if (dati.qty > r.qty) throw new Avviso(`Quantità mancante: al massimo ${r.qty}, quanti ne servono all'ordine.`);
    await tx
      .update(ordineRighe)
      .set({ mancanteIl: new Date(), mancanteDaId: io.id, mancanteMotivo: dati.motivo, mancanteQty: dati.qty, mancanteNota: dati.nota, arrivoPrevisto: null, pronto: false })
      .where(eq(ordineRighe.id, r.id));
    const chi = AVVISI_MANCANTE[dati.avvisa];
    const nota = dati.nota ? ` · ${dati.nota}` : "";
    await annota(tx, io, { ordineId: o.id }, `Segnalato mancante: ${dati.qty} × ${r.descrizione} (${dati.motivo.toLowerCase()})${nota}. Avvisati: ${chi.testo.replace("Solo ", "")}.`);
    await avvisa(tx, io, { ruoli: [...chi.ruoli] }, `${io.nome} segnala mancante su ${o.codice}: ${dati.qty} × ${r.descrizione} (${dati.motivo.toLowerCase()})`, `/ordini/${o.codice}`);
    return `${r.descrizione}: in attesa pezzo`;
  });
}

export async function impostaArrivoPrevisto(dati: FormData) {
  const schema = z.object({ id: idRiga, rigaId: idRiga, arrivo: z.union([z.literal(""), data("Arrivo previsto")]) });
  return esegui(MAGAZZINO, schema, dati, async ({ tx, io, dati }) => {
    const { o, r } = await riga(tx, io, dati.id, dati.rigaId);
    if (!r.mancanteIl) throw new Avviso(`${r.descrizione} non è segnalato come mancante.`);
    const arrivo = dati.arrivo || null;
    await tx.update(ordineRighe).set({ arrivoPrevisto: arrivo }).where(eq(ordineRighe.id, r.id));
    const testo = arrivo ? `Arrivo previsto ${r.descrizione}: ${giorno(arrivo)}` : `Arrivo previsto ${r.descrizione}: da definire`;
    await annota(tx, io, { ordineId: o.id }, testo);
    if (o.tecnicoId) await avvisa(tx, io, { persone: [o.tecnicoId] }, `${o.codice} · ${testo}`, `/ordini/${o.codice}`);
    return arrivo ? `Arrivo previsto il ${giorno(arrivo)}` : "Data di arrivo tolta";
  });
}

export async function pezzoArrivato(dati: FormData) {
  return esegui(OFFICINA, z.object({ id: idRiga, rigaId: idRiga }), dati, async ({ tx, io, dati }) => {
    const { o, r } = await riga(tx, io, dati.id, dati.rigaId);
    if (!r.mancanteIl) throw new Avviso(`${r.descrizione} non è in attesa.`);
    await tx
      .update(ordineRighe)
      .set({ mancanteIl: null, mancanteDaId: null, mancanteMotivo: "", mancanteQty: null, mancanteNota: "", arrivoPrevisto: null })
      .where(eq(ordineRighe.id, r.id));
    await annota(tx, io, { ordineId: o.id }, `Pezzo arrivato: ${r.descrizione}`);
    if (o.tecnicoId) await avvisa(tx, io, { persone: [o.tecnicoId] }, `${o.codice}: arrivato ${r.descrizione}, puoi riprendere l'assemblaggio`, `/ordini/${o.codice}`);
    return `${r.descrizione}: pezzo arrivato`;
  });
}

/** Task per Magazzino e Amministrazione con tutti i pezzi che mancano per finire l'assemblaggio. */
export async function inviaTaskPezzi(dati: FormData) {
  return esegui(OFFICINA, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const [o] = await tx.select().from(ordini).where(eq(ordini.id, dati.id)).for("update");
    if (!o) throw new Avviso("Ordine non trovato.");
    if (io.ruolo === "tec" && o.tecnicoId !== io.id) throw new Avviso(`L'ordine ${o.codice} non è assegnato a te.`);
    const mancanti = await tx
      .select()
      .from(ordineRighe)
      .where(and(eq(ordineRighe.ordineId, o.id), isNotNull(ordineRighe.mancanteIl)))
      .orderBy(asc(ordineRighe.id));
    if (!mancanti.length) throw new Avviso("Nessun pezzo segnalato come mancante: usa prima «Segnala mancante» sulla riga.");
    const elenco = mancanti.map((r) => `${pezzi(r.mancanteQty)} ${r.descrizione}`).join(", ");
    await avvisa(tx, io, { ruoli: [...RUOLI_TASK_PEZZI] }, `Task da ${io.nome}: per l'assemblaggio di ${o.codice} mancano ${elenco}`, `/ordini/${o.codice}`);
    await annota(tx, io, { ordineId: o.id }, `Task pezzi mancanti inviato a Magazzino e Amministrazione: ${elenco}`);
    return `Task inviato a Magazzino e Amministrazione (${mancanti.length} ${mancanti.length === 1 ? "pezzo" : "pezzi"})`;
  });
}
