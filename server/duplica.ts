import { asc, eq, inArray } from "drizzle-orm";
import type { Tx } from "@/db";
import { articoli, clienti, preventivi, preventivoRighe } from "@/db/schema";
import { aggiungiGiorni, oggi } from "@/lib/formato";
import { GIORNI_SCADENZA } from "@/lib/scadenze";
import type { Persona } from "@/lib/sessione";
import { Avviso, annota, cifre, prossimo } from "./esegui";

export type RichiestaDuplica = {
  /** Preventivo da copiare: resta com'era. */
  id: number;
  /** Cliente del nuovo preventivo: se manca, lo stesso dell'originale. */
  clienteId?: number;
  /** Titolo del nuovo preventivo: se manca, quello dell'originale. */
  titolo?: string;
  /** Prezzi, costi e descrizioni presi dal catalogo di oggi invece che dall'originale. */
  aggiornaPrezzi: boolean;
};

/**
 * Crea un nuovo preventivo in «Bozza» copiando voci, quantità e sconti di uno esistente (#38).
 * Il nuovo preventivo ha un codice suo, versione 1, chi duplica come responsabile e una scadenza nuova (#37).
 * Le voci di articoli archiviati non vengono copiate: non si possono più offrire.
 * L'originale non viene modificato: riceve solo una nota nello storico.
 */
export async function duplicaPreventivo(tx: Tx, io: Persona, r: RichiestaDuplica) {
  const [origine] = await tx.select().from(preventivi).where(eq(preventivi.id, r.id));
  if (!origine) throw new Avviso("Preventivo da duplicare non trovato.");

  const clienteId = r.clienteId ?? origine.clienteId;
  const [cliente] = await tx.select({ id: clienti.id, nome: clienti.nome }).from(clienti).where(eq(clienti.id, clienteId));
  if (!cliente) throw new Avviso("Cliente non trovato.");

  const righe = await tx.select().from(preventivoRighe).where(eq(preventivoRighe.preventivoId, origine.id)).orderBy(asc(preventivoRighe.id));
  // le voci personalizzate non sono in catalogo: si copiano come sono
  const codici = righe.flatMap((v) => v.articoloCodice ?? []);
  const catalogo = codici.length ? await tx.select().from(articoli).where(inArray(articoli.codice, codici)) : [];
  const archiviati = righe.filter((v) => catalogo.find((a) => a.codice === v.articoloCodice)?.attivo === false);
  const daCopiare = righe.filter((v) => !archiviati.includes(v));

  const anno = oggi().slice(0, 4);
  const codice = `PV-${anno}-${cifre(await prossimo(tx, `PV-${anno}`), 3)}`;
  const [nuovo] = await tx
    .insert(preventivi)
    .values({
      codice,
      clienteId,
      responsabileId: io.id,
      titolo: r.titolo?.trim() || origine.titolo,
      scadenza: aggiungiGiorni(oggi(), GIORNI_SCADENZA),
      promemoriaGiorni: origine.promemoriaGiorni,
      priorita: origine.priorita,
    })
    .returning();

  let prezziCambiati = 0;
  if (daCopiare.length) {
    await tx.insert(preventivoRighe).values(
      daCopiare.map((v) => {
        const a = r.aggiornaPrezzi ? catalogo.find((x) => x.codice === v.articoloCodice) : undefined;
        if (a && Number(a.prezzo) !== Number(v.prezzo)) prezziCambiati++;
        return {
          preventivoId: nuovo.id,
          articoloCodice: v.articoloCodice,
          servizio: v.servizio,
          descrizione: a?.nome ?? v.descrizione,
          prezzo: a?.prezzo ?? v.prezzo,
          costo: a?.costo ?? v.costo,
          qty: v.qty,
          sconto: v.sconto,
        };
      }),
    );
  }

  const listino = r.aggiornaPrezzi
    ? prezziCambiati
      ? ` · ${prezziCambiati} ${prezziCambiati === 1 ? "prezzo aggiornato" : "prezzi aggiornati"} al listino attuale`
      : " · prezzi già allineati al listino"
    : " · prezzi dell'originale";
  const saltate = archiviati.length ? ` · non copiate perché archiviate: ${archiviati.map((v) => v.articoloCodice).join(", ")}` : "";
  await annota(tx, io, { preventivoId: nuovo.id }, `Preventivo creato duplicando ${origine.codice}${clienteId !== origine.clienteId ? ` per ${cliente.nome}` : ""}${listino}${saltate}`);
  await annota(tx, io, { preventivoId: origine.id }, `Duplicato nel nuovo preventivo ${codice}`);

  return { codice, prezziCambiati, vociSaltate: archiviati.length };
}
