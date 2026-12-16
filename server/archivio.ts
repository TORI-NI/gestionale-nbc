"use server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { richiesteEliminazione } from "@/db/schema";
import { ALTRO_MOTIVO, GIORNI_RIPENSAMENTO, MOTIVI_ARCHIVIO, TIPI_SCHEDA, type TipoScheda } from "@/lib/dominio";
import { giorno, isoData } from "@/lib/formato";
import { decideEliminazioni, puoArchiviare, soloCeoInArchivio } from "@/lib/permessi-archivio";
import type { Persona } from "@/lib/sessione";
import { eliminazioneAperta, richiediEliminabile } from "./eliminazioni";
import { Avviso, TUTTI, annota, avvisa, esegui, facoltativo, idRiga, testo } from "./esegui";
import { type Scheda, caricaScheda } from "./schede";

/** `id` è l'id della scheda o il codice dell'articolo. */
const quale = { tipo: z.enum(TIPI_SCHEDA, "Scheda non valida"), id: testo("Scheda", 1000) };

/** Legge e blocca la scheda e verifica che questa persona possa gestirla. */
async function apri(tx: Tx, io: Persona, { tipo, id }: { tipo: TipoScheda; id: string }) {
  const scheda = await caricaScheda(tx, io, tipo, [id]);
  if (!scheda) throw new Avviso("Scheda non trovata: forse è stata eliminata. Ricarica la pagina.");
  if (!puoArchiviare(tipo, io.ruolo, io.id, scheda.responsabileId, scheda.tipoEvento)) throw new Avviso("Questa scheda non è affidata a te: non puoi archiviarla né eliminarla.");
  return scheda;
}

/** Ripristinare ed eliminare un cliente spetta solo al CEO, e il cliente deve essere già in archivio (#95). */
function richiediCeoPerCliente(io: Persona, tipo: TipoScheda, s: Scheda) {
  if (!soloCeoInArchivio(tipo)) return;
  if (!decideEliminazioni(io.ruolo)) throw new Avviso("I clienti archiviati li gestisce solo il CEO.");
  if (!s.archiviata) throw new Avviso(`${s.nome}: un cliente si elimina solo dall'archivio. Prima archivialo.`);
}

export async function archiviaScheda(dati: FormData) {
  const schema = z
    .object({ ...quale, motivo: testo("Motivo"), dettagli: facoltativo(300) })
    .refine((d) => MOTIVI_ARCHIVIO[d.tipo].includes(d.motivo), "Scegli il motivo dall'elenco.")
    .refine((d) => d.motivo !== ALTRO_MOTIVO || d.dettagli, `Con «${ALTRO_MOTIVO}» spiega il motivo nei dettagli.`);
  return esegui(TUTTI, schema, dati, async ({ tx, io, dati: { motivo, dettagli, ...dati } }) => {
    const s = await apri(tx, io, dati);
    if (s.archiviata) throw new Avviso(`${s.nome}: già in archivio.`);
    await s.primaDiArchiviare?.();
    const completo = dettagli ? `${motivo}: ${dettagli}` : motivo;
    await s.segna(completo);
    if (s.storico) await annota(tx, io, s.storico, `Archiviato da ${io.nome}. Motivo: ${completo}`);
    if (soloCeoInArchivio(dati.tipo) && !decideEliminazioni(io.ruolo)) await avvisa(tx, io, { ruoli: ["ceo"] }, `${io.nome} ha archiviato: ${s.nome}`, s.href);
    return `${s.nome} archiviat${s.desinenza}. Motivo: ${completo}`;
  });
}

export async function ripristinaScheda(dati: FormData) {
  return esegui(TUTTI, z.object(quale), dati, async ({ tx, io, dati }) => {
    const s = await apri(tx, io, dati);
    if (!s.archiviata) throw new Avviso(`${s.nome}: non è in archivio.`);
    richiediCeoPerCliente(io, dati.tipo, s);
    const aperta = await eliminazioneAperta(tx, dati.tipo, s.riferimenti);
    if (aperta?.stato === "Programmata") throw new Avviso(`${s.nome}: eliminazione programmata per il ${quando(aperta.eseguiIl!)}. Per ripristinare, il CEO deve annullarla.`);
    await s.segna(null);
    if (s.storico) await annota(tx, io, s.storico, `Ripristinato dall'archivio da ${io.nome}`);
    return `${s.nome} ripristinat${s.desinenza}`;
  });
}

const quando = (d: Date) => giorno(isoData(d));

/** Il CEO ha detto sì: la scheda va in archivio e si elimina da sola dopo GIORNI_RIPENSAMENTO (server/eliminazioni.ts). */
async function programma(tx: Tx, ceo: Persona, r: typeof richiesteEliminazione.$inferSelect, s: Scheda) {
  const eseguiIl = new Date(Date.now() + GIORNI_RIPENSAMENTO * 86_400_000);
  await tx.update(richiesteEliminazione).set({ stato: "Programmata", decisoDaId: ceo.id, decisoIl: new Date(), eseguiIl, eraArchiviata: s.archiviata }).where(eq(richiesteEliminazione.id, r.id));
  if (!s.archiviata) await s.segna(`In eliminazione: ${r.motivo}`);
  if (s.storico) await annota(tx, ceo, s.storico, `Eliminazione programmata per il ${quando(eseguiIl)} dal CEO ${ceo.nome}. Motivo: ${r.motivo}`);
  return quando(eseguiIl);
}

/**
 * Chiede l'eliminazione, sempre con un motivo. Decide il CEO in Validazioni e fino alla sua risposta la scheda
 * resta com'è; se a chiederla è lui, vale già come approvazione.
 */
export async function eliminaScheda(dati: FormData) {
  return esegui(TUTTI, z.object({ ...quale, motivo: testo("Motivo", 500) }), dati, async ({ tx, io, dati: { tipo, motivo, ...dati } }) => {
    const s = await apri(tx, io, { tipo, ...dati });
    richiediCeoPerCliente(io, tipo, s);
    await richiediEliminabile(s);
    const aperta = await eliminazioneAperta(tx, tipo, s.riferimenti);
    if (aperta?.stato === "Programmata") throw new Avviso(`${s.nome}: eliminazione già programmata per il ${quando(aperta.eseguiIl!)}.`);
    if (aperta) throw new Avviso(`${s.nome}: c'è già una richiesta di eliminazione in attesa del CEO${decideEliminazioni(io.ruolo) ? ", decidila in Validazioni" : ""}.`);
    const [r] = await tx.insert(richiesteEliminazione).values({ tipo, riferimenti: s.riferimenti, nome: s.nome, href: s.href, richiedenteId: io.id, motivo }).returning();
    if (decideEliminazioni(io.ruolo)) return `${s.nome}: eliminazione programmata per il ${await programma(tx, io, r, s)}. Fino ad allora si può annullare.`;

    if (s.storico) await annota(tx, io, s.storico, `Eliminazione chiesta al CEO da ${io.nome}. Motivo: ${motivo}`);
    await avvisa(tx, io, { ruoli: ["ceo"] }, `${io.nome} chiede di eliminare: ${s.nome}`, "/approvazioni");
    return `Richiesta di eliminazione inviata al CEO: ${s.nome}`;
  });
}

/** Pagina della scheda com'è adesso: archiviandola o ripristinandola può cambiare. */
const indirizzo = async (tx: Tx, io: Persona, r: typeof richiesteEliminazione.$inferSelect) => (await caricaScheda(tx, io, r.tipo, r.riferimenti))?.href ?? r.href;

/** Il CEO ci ripensa: la scheda torna com'era, fuori dall'archivio se ci era finita solo per l'eliminazione. */
export async function annullaEliminazione(dati: FormData) {
  return esegui(["ceo"], z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    const [r] = await tx.select().from(richiesteEliminazione).where(eq(richiesteEliminazione.id, dati.id)).for("update");
    if (!r) throw new Avviso("Eliminazione non trovata.");
    if (r.stato !== "Programmata") throw new Avviso(`L'eliminazione è già «${r.stato}»: ricarica la pagina.`);
    const s = await caricaScheda(tx, io, r.tipo, r.riferimenti);
    if (!r.eraArchiviata) await s?.segna(null);
    if (s?.storico) await annota(tx, io, s.storico, `Eliminazione annullata dal CEO ${io.nome}`);
    await tx.update(richiesteEliminazione).set({ stato: "Annullata", commento: `Annullata da ${io.nome}` }).where(eq(richiesteEliminazione.id, r.id));
    await avvisa(tx, io, { persone: [r.richiedenteId] }, `${r.nome}: il CEO ha annullato l'eliminazione`, await indirizzo(tx, io, r));
    return `Eliminazione annullata: ${r.nome}`;
  });
}

/** Il CEO approva o rifiuta un'eliminazione. I controlli si rifanno adesso: nel frattempo la scheda può essere stata usata. */
export async function decidiEliminazione(dati: FormData) {
  const schema = z.object({ id: idRiga, esito: z.enum(["Approvata", "Rifiutata"]), commento: facoltativo(500) });
  return esegui(["ceo"], schema, dati, async ({ tx, io, dati }) => {
    const [r] = await tx.select().from(richiesteEliminazione).where(eq(richiesteEliminazione.id, dati.id)).for("update");
    if (!r) throw new Avviso("Richiesta non trovata.");
    if (r.stato !== "In attesa CEO") throw new Avviso(`La richiesta è già «${r.stato}»: ricarica la pagina.`);
    const s = await caricaScheda(tx, io, r.tipo, r.riferimenti);
    const rispondi = async (esito: string) => avvisa(tx, io, { persone: [r.richiedenteId] }, `${r.nome}: il CEO ${esito}`, await indirizzo(tx, io, r));

    if (dati.esito === "Approvata" && s) {
      await richiediEliminabile(s);
      const data = await programma(tx, io, r, s);
      await rispondi(`ha approvato l'eliminazione. Si elimina il ${data}`);
      return `Eliminazione approvata: ${r.nome}. Si elimina il ${data}, fino ad allora si può annullare.`;
    }
    if (dati.esito === "Rifiutata" && !dati.commento) throw new Avviso("Per rifiutare scrivi un commento per chi ha chiesto l'eliminazione.");
    // una scheda che non c'è più non ha niente da programmare: resta solo da chiudere la richiesta
    await tx.update(richiesteEliminazione).set({ stato: dati.esito, decisoDaId: io.id, decisoIl: new Date(), commento: dati.commento }).where(eq(richiesteEliminazione.id, r.id));
    if (dati.esito === "Approvata") return `${r.nome}: non c'è più, richiesta chiusa`;
    if (s?.storico) await annota(tx, io, s.storico, `Eliminazione rifiutata dal CEO ${io.nome}: ${dati.commento}`);
    await rispondi(`ha rifiutato l'eliminazione: ${dati.commento}`);
    return `Eliminazione rifiutata: ${r.nome}`;
  });
}
