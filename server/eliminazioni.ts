import "server-only";
import { and, arrayOverlaps, asc, eq, inArray, lte } from "drizzle-orm";
import { type Tx, db } from "@/db";
import { logAttivita, notifiche, richiesteEliminazione, staff } from "@/db/schema";
import type { StatoEliminazione, TipoScheda } from "@/lib/dominio";
import type { Persona } from "@/lib/sessione";
import { Avviso, annota } from "./esegui";
import { type Scheda, caricaScheda } from "./schede";

/** Eliminazioni non ancora concluse: finché ce n'è una, sulla stessa scheda non se ne apre un'altra. */
const APERTE: StatoEliminazione[] = ["In attesa CEO", "Programmata"];
const aperteDi = (tipo: TipoScheda) => and(eq(richiesteEliminazione.tipo, tipo), inArray(richiesteEliminazione.stato, APERTE));

export async function eliminazioneAperta(tx: Tx, tipo: TipoScheda, riferimenti: string[]) {
  const [r] = await tx.select().from(richiesteEliminazione).where(and(aperteDi(tipo), arrayOverlaps(richiesteEliminazione.riferimenti, riferimenti))).limit(1);
  return r;
}

/** Eliminazioni aperte di un tipo, per riferimento della scheda: le pagine le segnalano. */
export async function eliminazioniAperte(tipo: TipoScheda) {
  const aperte = await db().query.richiesteEliminazione.findMany({ where: aperteDi(tipo), with: { richiedente: { columns: { nome: true } }, decisoDa: { columns: { nome: true } } } });
  return new Map(aperte.flatMap((r) => r.riferimenti.map((rif) => [rif, r] as const)));
}

/** Ordini, documenti e merce non perdono mai il loro riferimento: con qualcosa di collegato si può solo archiviare. */
export async function richiediEliminabile(s: Scheda) {
  const legami = (await s.legami?.()) ?? [];
  if (legami.length) throw new Avviso(`${s.nome} non si può eliminare: ha ancora ${legami.join(", ")}. ${s.archiviata ? "Può restare in archivio." : `Puoi archiviarl${s.desinenza}.`}`);
}

async function eliminaDavvero(tx: Tx, ceo: Persona, s: Scheda, motivo: string) {
  await s.elimina();
  if (s.clienteId) await annota(tx, ceo, { clienteId: s.clienteId }, `${s.nome} eliminat${s.desinenza} dal CEO ${ceo.nome}. Motivo: ${motivo}`);
}

/**
 * Conclude le eliminazioni approvate dal CEO il cui tempo di ripensamento è finito. Gira quando qualcuno usa il
 * gestionale, come gli alert di scadenza (server/scadenze.ts): non serve un programma pianificato.
 */
export async function concludiEliminazioni() {
  const scadute = await db()
    .select({ id: richiesteEliminazione.id })
    .from(richiesteEliminazione)
    .where(and(eq(richiesteEliminazione.stato, "Programmata"), lte(richiesteEliminazione.eseguiIl, new Date())))
    .orderBy(asc(richiesteEliminazione.eseguiIl), asc(richiesteEliminazione.id));
  for (const { id } of scadute) {
    // una alla volta: se una non riesce, le altre vanno avanti e lei riprova alla prossima visita
    await db()
      .transaction((tx) => concludi(tx, id))
      .catch((errore) => console.error("Eliminazione programmata non riuscita", { id, errore }));
  }
}

async function concludi(tx: Tx, id: number) {
  // skip locked: se due pagine arrivano insieme la esegue una sola; se il CEO la sta annullando, vince lui
  const [r] = await tx
    .select()
    .from(richiesteEliminazione)
    .where(and(eq(richiesteEliminazione.id, id), eq(richiesteEliminazione.stato, "Programmata")))
    .for("update", { skipLocked: true });
  if (!r) return;
  const [ceo] = await tx.select().from(staff).where(eq(staff.id, r.decisoDaId!));
  const chiudi = (stato: StatoEliminazione, commento: string) => tx.update(richiesteEliminazione).set({ stato, commento }).where(eq(richiesteEliminazione.id, id));

  const s = await caricaScheda(tx, ceo, r.tipo, r.riferimenti);
  const legami = (await s?.legami?.()) ?? [];
  if (s && legami.length) {
    // nel frattempo è stata usata: resta in archivio, e lo sanno il CEO e chi l'aveva chiesto
    const perche = `non eliminat${s.desinenza}, ha ancora ${legami.join(", ")}. Resta in archivio.`;
    await chiudi("Annullata", `${s.nome}: ${perche}`);
    await tx.insert(notifiche).values([...new Set([ceo.id, r.richiedenteId])].map((staffId) => ({ staffId, testo: `${s.nome}: ${perche}`, href: s.href })));
    return;
  }
  if (s) await eliminaDavvero(tx, ceo, s, r.motivo);
  await chiudi("Approvata", "Eliminazione approvata dal CEO e non annullata");
  await tx.insert(logAttivita).values({ staffId: ceo.id, nome: ceo.nome, ruolo: ceo.ruolo, azione: `Eliminazione programmata conclusa: ${r.nome}` });
}
