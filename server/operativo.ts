"use server";
import { and, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Tx } from "@/db";
import { articoli, clienti, ddt, ddtRighe, movimenti, ordineRighe, ordini, preventivi, richiesteModifica, staff } from "@/db/schema";
import { CATEGORIE_MAGAZZINO, CENTRALE, CORRIERI, STATI_ORDINE, TIPI_ARTICOLO, nomeMagazzino } from "@/lib/dominio";
import { eanValido, normalizzaEan } from "@/lib/ean";
import { oggi } from "@/lib/formato";
import { causaleIn } from "@/lib/magazzini";
import type { Persona } from "@/lib/sessione";
import { Avviso, annota, avvisa, cifre, esegui, facoltativo, idRiga, importo, intero, prossimo, salvaSeNonCambiato, testo, versioneLetta } from "./esegui";
import { GIACENZA_INIZIALE, RETTIFICA, giacenzeMagazzini, magazziniOrdini, muovi } from "./magazzino";

const MAGAZZINO = ["ceo", "mag"] as const;
const OFFICINA = ["ceo", "mag", "tec"] as const;

type Ordine = typeof ordini.$inferSelect;

/** Un tecnico lavora solo sugli ordini assegnati a lui. */
async function ordine(tx: Tx, io: Persona, id: number): Promise<Ordine> {
  const [o] = await tx.select().from(ordini).where(eq(ordini.id, id)).for("update");
  if (!o) throw new Avviso("Ordine non trovato.");
  if (io.ruolo === "tec" && o.tecnicoId !== io.id) throw new Avviso(`L'ordine ${o.codice} non è assegnato a te.`);
  return o;
}

/** #98: un ordine «Pronto / Spedito» è un riepilogo in sola lettura; restano solo DDT e spedizione. */
async function ordineInLavorazione(tx: Tx, io: Persona, id: number) {
  const o = await ordine(tx, io, id);
  if (o.stato === "Pronto / Spedito") throw new Avviso(`L'ordine ${o.codice} è pronto: non si modifica più.`);
  return o;
}

/**
 * Scarica i pezzi dal magazzino, una volta sola, quando l'ordine esce da «Da preparare».
 * I pezzi escono dal magazzino dell'ordine (#76): il Centrale, o il negozio dove sono stati trasferiti.
 */
async function preleva(tx: Tx, io: Persona, o: Ordine) {
  if (o.prelevatoIl) return;
  const righe = await tx
    .select({ codice: articoli.codice, nome: articoli.nome, qty: ordineRighe.qty })
    .from(ordineRighe)
    // le voci personalizzate non hanno un articolo: qui restano fuori, perché il magazzino non le conta
    .innerJoin(articoli, eq(articoli.codice, ordineRighe.articoloCodice))
    .where(and(eq(ordineRighe.ordineId, o.id), sql`${articoli.tipo} <> 'Servizio'`))
    .orderBy(articoli.codice) // ordine fisso: due prelievi contemporanei non si bloccano a vicenda
    .for("update", { of: articoli });
  const dove = (await magazziniOrdini(tx, [o.id])).get(o.id) ?? CENTRALE;
  const giacenze = await giacenzeMagazzini(tx, righe.map((r) => r.codice));
  const presenti = (codice: string) => giacenze.get(codice)?.get(dove) ?? 0;
  const mancanti = righe.filter((r) => presenti(r.codice) < r.qty);
  if (mancanti.length) {
    const elenco = mancanti.map((r) => `${r.nome} (servono ${r.qty}, disponibili ${presenti(r.codice)})`).join(", ");
    const dovePezzi = dove === CENTRALE ? "" : ` in ${nomeMagazzino(dove)}`;
    throw new Avviso(`Giacenza insufficiente${dovePezzi}: ${elenco}`, [
      { a: { ruoli: ["comm", "ceo"] }, testo: `${o.codice} bloccato, mancano pezzi${dovePezzi}: ${elenco}`, href: `/ordini/${o.codice}`, unaVolta: true },
    ]);
  }
  for (const r of righe) await muovi(tx, io, r.codice, -r.qty, causaleIn(dove, `Prelievo per ${o.codice}`), o.id);
  await tx.update(ordini).set({ prelevatoIl: new Date() }).where(eq(ordini.id, o.id));
  await annota(tx, io, { ordineId: o.id }, dove === CENTRALE ? "Pezzi prelevati dal magazzino" : `Pezzi prelevati da ${nomeMagazzino(dove)}`);
}

/* ---------- Ordini ---------- */

export async function assegnaOrdine(dati: FormData) {
  const schema = z.object({ id: idRiga, tecnicoId: z.coerce.number().int().positive("Seleziona un tecnico") });
  return esegui(MAGAZZINO, schema, dati, async ({ tx, io, dati }) => {
    const o = await ordineInLavorazione(tx, io, dati.id);
    const [tecnico] = await tx.select().from(staff).where(and(eq(staff.id, dati.tecnicoId), eq(staff.ruolo, "tec"), eq(staff.attivo, true)));
    if (!tecnico) throw new Avviso("Seleziona un tecnico.");
    await preleva(tx, io, o);
    await tx
      .update(ordini)
      .set({ tecnicoId: tecnico.id, stato: o.stato === "Da preparare" ? "Assegnato al tecnico" : o.stato })
      .where(eq(ordini.id, o.id));
    await annota(tx, io, { ordineId: o.id }, `Ordine assegnato al tecnico ${tecnico.nome}`);
    await avvisa(tx, io, { persone: [tecnico.id] }, `Ti è stato assegnato l'ordine ${o.codice}`, `/ordini/${o.codice}`);
    return `Assegnato a ${tecnico.nome}`;
  });
}

export async function aggiornaStatoOrdine(dati: FormData) {
  return esegui(["ceo", "tec"], z.object({ id: idRiga, stato: z.enum(STATI_ORDINE) }), dati, async ({ tx, io, dati }) => {
    const o = await ordineInLavorazione(tx, io, dati.id);
    if (dati.stato === o.stato) throw new Avviso(`L'ordine è già in stato «${o.stato}».`);
    if (dati.stato === "Da preparare") throw new Avviso("I pezzi sono già stati prelevati: l'ordine non può tornare da preparare.");
    if (!o.tecnicoId) throw new Avviso("Prima assegna l'ordine a un tecnico.");
    await tx.update(ordini).set({ stato: dati.stato }).where(eq(ordini.id, o.id));
    await annota(tx, io, { ordineId: o.id }, `Stato aggiornato a «${dati.stato}»`);
    if (dati.stato === "Pronto / Spedito") {
      await avvisa(tx, io, { ruoli: ["mag"] }, `${o.codice} completato dal tecnico, pronto per DDT/spedizione`, `/ordini/${o.codice}`);
    }
    return `Ordine ${o.codice}: ${dati.stato}`;
  });
}

export async function segnaPronto(dati: FormData) {
  return esegui(OFFICINA, z.object({ id: idRiga, rigaId: idRiga, pronto: z.stringbool() }), dati, async ({ tx, io, dati }) => {
    await ordineInLavorazione(tx, io, dati.id);
    const [r] = await tx.select().from(ordineRighe).where(and(eq(ordineRighe.id, dati.rigaId), eq(ordineRighe.ordineId, dati.id)));
    if (dati.pronto && r?.mancanteIl) throw new Avviso(`${r.descrizione} è in attesa del pezzo: prima segna «Pezzo arrivato».`);
    await tx.update(ordineRighe).set({ pronto: dati.pronto }).where(and(eq(ordineRighe.id, dati.rigaId), eq(ordineRighe.ordineId, dati.id)));
    return dati.pronto ? "Componente pronto" : "Componente da completare";
  });
}

export async function salvaSeriali(dati: FormData) {
  return esegui(OFFICINA, z.object({ id: idRiga, rigaId: idRiga, seriali: facoltativo(500), ...versioneLetta }), dati, async ({ tx, io, dati }) => {
    const o = await ordineInLavorazione(tx, io, dati.id);
    const riga = and(eq(ordineRighe.id, dati.rigaId), eq(ordineRighe.ordineId, dati.id));
    await salvaSeNonCambiato(tx, io, ordineRighe, riga, dati, { seriali: dati.seriali }, { nome: `Ordine ${o.codice}`, href: `/ordini/${o.codice}` });
    return "Seriali salvati";
  });
}

export async function salvaNoteTecniche(dati: FormData) {
  return esegui(OFFICINA, z.object({ id: idRiga, note: facoltativo(4000), ...versioneLetta }), dati, async ({ tx, io, dati }) => {
    const o = await ordineInLavorazione(tx, io, dati.id);
    await salvaSeNonCambiato(tx, io, ordini, eq(ordini.id, o.id), dati, { noteTecniche: dati.note }, { nome: `Ordine ${o.codice}`, href: `/ordini/${o.codice}` });
    return "Note tecniche salvate";
  });
}

/* ---------- Richieste di modifica ---------- */

export async function richiediModifica(dati: FormData) {
  const schema = z.object({ id: idRiga, oggetto: testo("Descrizione modifica", 1000), impatto: facoltativo() });
  return esegui(["ceo", "tec"], schema, dati, async ({ tx, io, dati }) => {
    const o = await ordineInLavorazione(tx, io, dati.id);
    const codice = "MOD-" + cifre(await prossimo(tx, "MOD"), 3);
    await tx.insert(richiesteModifica).values({ codice, ordineId: o.id, richiedenteId: io.id, oggetto: dati.oggetto, impatto: dati.impatto || "Da valutare" });
    await annota(tx, io, { ordineId: o.id }, `Richiesta modifica preventivo ${codice}: ${dati.oggetto}`);
    await avvisa(tx, io, { ruoli: ["ceo"] }, `Tecnico ${io.nome} chiede modifica su ${o.codice}`, "/approvazioni");
    await avvisa(tx, io, { ruoli: ["comm"] }, `Richiesta modifica tecnica su ${o.codice} (${codice})`, `/ordini/${o.codice}`);
    return "Richiesta inviata a CEO e Commerciale";
  });
}

export async function decidiModifica(dati: FormData) {
  return esegui(["ceo"], z.object({ id: idRiga, esito: z.enum(["Approvata", "Rifiutata"]) }), dati, async ({ tx, io, dati }) => {
    const [m] = await tx
      .update(richiesteModifica)
      .set({ stato: dati.esito })
      .where(and(eq(richiesteModifica.id, dati.id), eq(richiesteModifica.stato, "In attesa CEO")))
      .returning();
    if (!m) throw new Avviso("Richiesta già decisa: ricarica la pagina.");
    const [o] = await tx
      .select({ id: ordini.id, codice: ordini.codice, preventivoId: ordini.preventivoId, pv: preventivi.codice })
      .from(ordini)
      .leftJoin(preventivi, eq(preventivi.id, ordini.preventivoId))
      .where(eq(ordini.id, m.ordineId));
    const esito = dati.esito.toLowerCase();
    const nota = `Modifica tecnica ${m.codice} ${esito} dal CEO: ${m.oggetto}`;
    await annota(tx, io, { ordineId: o.id }, nota);
    if (o.preventivoId) await annota(tx, io, { preventivoId: o.preventivoId }, nota);
    await avvisa(tx, io, { persone: [m.richiedenteId] }, `La tua richiesta ${m.codice} su ${o.codice} è stata ${esito}`, `/ordini/${o.codice}`);
    await avvisa(tx, io, { ruoli: ["comm"] }, `Richiesta tecnica ${m.codice} (${o.codice}) ${esito} dal CEO`, o.pv ? `/preventivi/${o.pv}` : `/ordini/${o.codice}`);
    return `Richiesta ${m.codice} ${esito}`;
  });
}

/* ---------- DDT e spedizione ---------- */

export async function generaDdt(dati: FormData) {
  const schema = z.object({ id: idRiga, colli: intero("Colli", 1, 999), peso: z.coerce.number({ error: "Peso: numero non valido" }).min(0).max(9999) });
  return esegui(MAGAZZINO, schema, dati, async ({ tx, io, dati }) => {
    const o = await ordine(tx, io, dati.id);
    if (!o.prelevatoIl) throw new Avviso("Prima prepara l'ordine: i pezzi non sono ancora stati prelevati.");
    const [gia] = await tx.select().from(ddt).where(eq(ddt.ordineId, o.id));
    if (gia) throw new Avviso(`Esiste già ${gia.numero} per questo ordine.`);
    const [c] = await tx.select().from(clienti).where(eq(clienti.id, o.clienteId));
    const anno = oggi().slice(0, 4);
    const numero = `DDT-${anno}-${cifre(await prossimo(tx, `DDT-${anno}`), 4)}`;
    const [d] = await tx
      .insert(ddt)
      .values({ numero, data: oggi(), ordineId: o.id, destinatario: c.nome, indirizzo: c.indirizzo, corriere: o.corriere, tracking: o.tracking, colli: dati.colli, peso: dati.peso })
      .returning();
    const righe = await tx
      .select({ descrizione: ordineRighe.descrizione, seriali: ordineRighe.seriali, qty: ordineRighe.qty })
      .from(ordineRighe)
      .leftJoin(articoli, eq(articoli.codice, ordineRighe.articoloCodice))
      // sul DDT viaggiano solo beni: lo dice il catalogo o, per le voci personalizzate, la riga stessa
      .where(and(eq(ordineRighe.ordineId, o.id), sql`coalesce(${articoli.tipo} <> 'Servizio', not ${ordineRighe.servizio})`))
      .orderBy(ordineRighe.id);
    if (!righe.length) throw new Avviso("L'ordine contiene solo servizi: non serve un DDT.");
    await tx.insert(ddtRighe).values(righe.map((r) => ({ ddtId: d.id, descrizione: r.descrizione + (r.seriali ? ` (S/N: ${r.seriali})` : ""), qty: r.qty })));
    await annota(tx, io, { ordineId: o.id }, `Generato ${numero}`);
    return `${numero} generato`;
  });
}

export async function registraSpedizione(dati: FormData) {
  const schema = z.object({ id: idRiga, corriere: z.enum(CORRIERI), tracking: facoltativo(80) });
  return esegui(MAGAZZINO, schema, dati, async ({ tx, io, dati }) => {
    const o = await ordine(tx, io, dati.id);
    if (o.corriere && o.stato === "Pronto / Spedito") throw new Avviso(`L'ordine ${o.codice} è già stato affidato a ${o.corriere}.`);
    if (!dati.tracking && dati.corriere !== "Ritiro in sede") throw new Avviso("Inserisci il codice tracking del corriere.");
    await preleva(tx, io, o);
    await tx.update(ordini).set({ corriere: dati.corriere, tracking: dati.tracking, stato: "Pronto / Spedito" }).where(eq(ordini.id, o.id));
    await tx.update(ddt).set({ corriere: dati.corriere, tracking: dati.tracking }).where(eq(ddt.ordineId, o.id));
    await annota(tx, io, { ordineId: o.id }, dati.tracking ? `Affidato a ${dati.corriere} · Tracking ${dati.tracking}` : dati.corriere);
    return `Spedizione registrata: ${dati.corriere}`;
  });
}

/* ---------- Inventario ---------- */

const MAX_RETTIFICA = 9999;

export async function rettificaGiacenza(dati: FormData) {
  const delta = intero("Quantità", -MAX_RETTIFICA, MAX_RETTIFICA).refine((n) => n !== 0, "Quantità: serve un numero diverso da zero");
  return esegui(MAGAZZINO, z.object({ codice: testo("Articolo", 60), delta, motivo: facoltativo(120) }), dati, async ({ tx, io, dati }) => {
    const a = await muovi(tx, io, dati.codice, dati.delta, dati.motivo ? `${RETTIFICA}: ${dati.motivo}` : RETTIFICA);
    if (!a) throw new Avviso("La giacenza non può scendere sotto zero.");
    return `${a.nome}: ${a.qty} pz`;
  });
}

// facoltativo: vuoto vuol dire «nessun codice a barre» (null nel database)
const campoEan = z
  .string()
  .default("")
  .transform(normalizzaEan)
  .refine((v) => v === "" || eanValido(v), "Codice a barre non valido: servono 8 o 13 cifre, controlla di averle scritte giuste.")
  .transform((v) => v || null);

/** Due articoli non possono avere lo stesso EAN: lo dice con il nome dell'altro articolo. */
async function eanLibero(tx: Tx, ean: string | null, escludi?: string) {
  if (!ean) return;
  const [altro] = await tx
    .select({ codice: articoli.codice, nome: articoli.nome })
    .from(articoli)
    .where(and(eq(articoli.ean, ean), escludi ? ne(articoli.codice, escludi) : undefined));
  if (altro) throw new Avviso(`Il codice a barre ${ean} è già usato da ${altro.nome} (${altro.codice}).`);
}

export async function creaArticolo(dati: FormData) {
  const schema = z.object({
    codice: testo("Codice", 40).toUpperCase().regex(/^[A-Z0-9-]+$/, "Codice: solo lettere, numeri e trattini"),
    nome: testo("Nome"),
    tipo: z.enum(TIPI_ARTICOLO),
    costo: importo("Costo"),
    prezzo: importo("Prezzo vendita"),
    qty: intero("Quantità iniziale", 0, 99_999),
    soglia: intero("Soglia minima", 0, 99_999),
    ean: campoEan,
  });
  return esegui(MAGAZZINO, schema, dati, async ({ tx, io, dati: { qty, ...campi } }) => {
    await eanLibero(tx, campi.ean);
    const [a] = await tx.insert(articoli).values({ ...campi, qty: 0 }).onConflictDoNothing().returning();
    if (!a) throw new Avviso(`Il codice ${campi.codice} esiste già.`);
    if (qty) await muovi(tx, io, a.codice, qty, GIACENZA_INIZIALE);
    return "Articolo aggiunto";
  });
}

export async function modificaArticolo(dati: FormData) {
  // il codice non cambia: lo usano preventivi, ordini e movimenti; la giacenza cambia solo con i movimenti
  const schema = z.object({
    codice: testo("Articolo", 60),
    nome: testo("Nome"),
    tipo: z.enum(CATEGORIE_MAGAZZINO, "Categoria non valida"),
    costo: importo("Costo"),
    prezzo: importo("Prezzo vendita"),
    soglia: intero("Soglia minima", 0, 99_999),
    ean: campoEan,
    ...versioneLetta,
  });
  return esegui(MAGAZZINO, schema, dati, async ({ tx, io, dati: { codice, aggiornatoIl, cambiati, ...campi } }) => {
    await eanLibero(tx, campi.ean, codice);
    const dove = and(eq(articoli.codice, codice), ne(articoli.tipo, "Servizio"));
    const [a] = await tx.select().from(articoli).where(dove).for("update");
    if (!a) throw new Avviso("Articolo non trovato.");
    const scheda = { nome: `Articolo ${a.codice} ${a.nome}`, href: `/inventario/${encodeURIComponent(a.codice)}` };
    await salvaSeNonCambiato(tx, io, articoli, dove, { aggiornatoIl, cambiati }, campi, scheda);
    return `Articolo ${campi.nome} aggiornato`;
  });
}
