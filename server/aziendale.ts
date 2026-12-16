"use server";
import { randomInt } from "node:crypto";
import { and, eq, ilike, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { apriDb } from "@/db";
import { articoli, blocchiAccesso, bustePaga, clienti, commercialistaLog, comunicazioni, comunicazioniLetture, ddt, eventi, notifiche, ordini, permessi, preventivi, richiesteAcquisto, staff, trattative } from "@/db/schema";
import { sbloccabile } from "@/lib/accessi";
import { gestisciAccount } from "@/lib/auth";
import { RUOLI, type Ruolo, TIPI_EVENTO, TIPI_PERMESSO, puoVedere } from "@/lib/dominio";
import { mese, oggi, periodo } from "@/lib/formato";
import { type Persona, trovaPersona } from "@/lib/sessione";
import { registraAccesso, togliBlocco } from "./blocchi";
import { Avviso, TUTTI, avvisa, cifre, data, email, esegui, eseguiEsterno, facoltativo, idRiga, importo, prossimo, testo } from "./esegui";

const HR = ["ceo", "amm"] as const;

/* ---------- Calendario ---------- */

export async function creaEvento(dati: FormData) {
  const schema = z.object({ titolo: testo("Titolo"), tipo: z.enum(TIPI_EVENTO), data: data("Data"), ora: z.string().regex(/^\d{2}:\d{2}$/, "Ora non valida") });
  return esegui(TUTTI, schema, dati, async ({ tx, io, dati }) => {
    await tx.insert(eventi).values({ ...dati, staffId: io.id });
    return "Evento aggiunto al calendario condiviso";
  });
}

export async function modificaEvento(dati: FormData) {
  const schema = z.object({
    id: idRiga,
    titolo: testo("Titolo"),
    tipo: z.enum(TIPI_EVENTO),
    data: data("Data"),
    ora: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/, "Ora non valida"),
  });
  return esegui(TUTTI, schema, dati, async ({ tx, io, dati }) => {
    const { id, ...campi } = dati;
    const [evento] = await tx.update(eventi).set(campi)
      .where(and(eq(eventi.id, id), eq(eventi.staffId, io.id)))
      .returning({ id: eventi.id });
    if (!evento) throw new Avviso("Evento non trovato o non modificabile da questo utente.");
    return "Evento aggiornato nel calendario condiviso";
  });
}

/* ---------- Permessi ---------- */

export async function richiediPermesso(dati: FormData) {
  const schema = z
    .object({ tipo: z.enum(TIPI_PERMESSO), dal: data("Dal"), al: data("Al"), motivo: facoltativo(300) })
    .refine((d) => d.al >= d.dal, "La data di fine è prima di quella di inizio");
  return esegui(TUTTI, schema, dati, async ({ tx, io, dati }) => {
    const codice = "PM-" + cifre(await prossimo(tx, "PM"), 3);
    await tx.insert(permessi).values({ ...dati, codice, staffId: io.id, motivo: dati.motivo || "Personale" });
    await avvisa(tx, io, { ruoli: ["amm"] }, `Nuova richiesta permesso da ${io.nome}`, "/hr");
    return "Richiesta inviata ad Amministrazione";
  });
}

export async function decidiPermesso(dati: FormData) {
  return esegui(HR, z.object({ id: idRiga, esito: z.enum(["Approvato", "Rifiutato"]) }), dati, async ({ tx, io, dati }) => {
    const [p] = await tx
      .update(permessi)
      .set({ stato: dati.esito, decisoDaId: io.id })
      .where(and(eq(permessi.id, dati.id), eq(permessi.stato, "In attesa")))
      .returning();
    if (!p) throw new Avviso("Richiesta già decisa: ricarica la pagina.");
    const esito = dati.esito.toLowerCase();
    await avvisa(tx, io, { persone: [p.staffId] }, `La tua richiesta (${p.tipo}, ${periodo(p.dal, p.al)}): ${esito} da ${io.nome}`, "/spazio?tab=permessi");
    return dati.esito === "Approvato" ? "Richiesta approvata e aggiunta al calendario condiviso" : "Richiesta rifiutata";
  });
}

/* ---------- Buste paga e commercialista ---------- */

export async function pubblicaBusta(dati: FormData) {
  const schema = z.object({
    staffId: idRiga,
    mese: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Mensilità non valida"),
    netto: importo("Netto in busta"),
    file: testo("Nome file PDF", 120),
  });
  return esegui(HR, schema, dati, async ({ tx, io, dati }) => {
    const [persona] = await tx.select().from(staff).where(eq(staff.id, dati.staffId));
    if (!persona) throw new Avviso("Dipendente non trovato.");
    const primo = dati.mese + "-01";
    const [b] = await tx.insert(bustePaga).values({ ...dati, mese: primo, pubblicataIl: oggi() }).onConflictDoNothing().returning();
    if (!b) throw new Avviso(`${persona.nome} ha già la busta paga di ${mese(primo)}.`);
    await avvisa(tx, io, { persone: [persona.id] }, `Nuova busta paga disponibile: ${mese(primo)}`, "/spazio?tab=buste");
    return `Cedolino pubblicato nel profilo privato di ${persona.nome}`;
  });
}

export async function leggiBusta(dati: FormData) {
  return esegui(TUTTI, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    await tx.update(bustePaga).set({ lettaIl: new Date() }).where(and(eq(bustePaga.id, dati.id), eq(bustePaga.staffId, io.id), isNull(bustePaga.lettaIl)));
    return "";
  });
}

export async function registraInvio(dati: FormData) {
  return esegui(HR, z.object({}), dati, async ({ tx }) => {
    await tx.insert(commercialistaLog).values({ data: oggi(), direzione: "Inviato", oggetto: `Pacchetto preventivi accettati, presenze e permessi ${mese(oggi())} inviato allo Studio` });
    return "Invio al commercialista registrato";
  });
}

/* ---------- Comunicazioni e notifiche ---------- */

export async function inviaComunicazione(dati: FormData) {
  return esegui(HR, z.object({ titolo: testo("Oggetto"), testo: testo("Messaggio", 4000) }), dati, async ({ tx, io, dati }) => {
    const [c] = await tx.insert(comunicazioni).values({ ...dati, autoreId: io.id }).returning();
    await tx.insert(comunicazioniLetture).values({ comunicazioneId: c.id, staffId: io.id });
    await avvisa(tx, io, { tutti: true }, `Nuova comunicazione: ${dati.titolo}`, "/spazio?tab=com");
    return "Comunicazione inviata a tutto il personale";
  });
}

export async function confermaLettura(dati: FormData) {
  return esegui(TUTTI, z.object({ id: idRiga }), dati, async ({ tx, io, dati }) => {
    await tx.insert(comunicazioniLetture).values({ comunicazioneId: dati.id, staffId: io.id }).onConflictDoNothing();
    return "Lettura confermata";
  });
}

export async function segnaNotificheLette(dati: FormData) {
  return esegui(TUTTI, z.object({}), dati, async ({ tx, io }) => {
    await tx.update(notifiche).set({ lettaIl: new Date() }).where(and(eq(notifiche.staffId, io.id), isNull(notifiche.lettaIl)));
    return "";
  });
}

/* ---------- Profilo e account dei dipendenti ---------- */

export async function salvaTelefono(dati: FormData) {
  return esegui(TUTTI, z.object({ telefono: facoltativo(40) }), dati, async ({ tx, io, dati }) => {
    await tx.update(staff).set({ telefono: dati.telefono }).where(eq(staff.id, io.id));
    return "Telefono aggiornato";
  });
}

// senza caratteri che si confondono a voce o su carta (0/O, 1/l/I)
const ALFABETO = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
const passwordProvvisoria = () => Array.from({ length: 12 }, () => ALFABETO[randomInt(ALFABETO.length)]).join("");


/** L'Amministrazione non può toccare l'account del CEO, né crearne un altro. */
function verificaGerarchia(io: Persona, ruolo: Ruolo) {
  if (ruolo === "ceo" && io.ruolo !== "ceo") throw new Avviso("Solo il CEO può gestire un account CEO.");
}

export async function creaDipendente(dati: FormData) {
  const schema = z.object({
    nome: testo("Nome"),
    email,
    ruolo: z.enum(RUOLI),
    qualifica: testo("Qualifica"),
    telefono: facoltativo(40),
    contratto: facoltativo(),
    assuntoIl: data("Data assunzione"),
  });
  return eseguiEsterno(HR, schema, dati, async ({ conn, io, dati }) => {
    verificaGerarchia(io, dati.ruolo);
    const [gia] = await conn.select().from(staff).where(eq(staff.email, dati.email));
    if (gia) throw new Avviso(`${dati.email} è già usata da ${gia.nome}.`);
    const password = passwordProvvisoria();
    const creato = await gestisciAccount<{ user: { id: string } }>("create-user", { email: dati.email, name: dati.nome, password, role: "user" }).catch((e) => {
      console.error("Creazione account non riuscita", e);
      throw new Avviso("Non è stato possibile creare l'account di accesso. Controlla che l'email non sia già registrata.");
    });
    try {
      await conn.insert(staff).values({ ...dati, authUserId: creato.user.id });
    } catch (e) {
      await gestisciAccount("remove-user", { userId: creato.user.id }); // niente account orfani
      throw e;
    }
    return { messaggio: `Account creato per ${dati.nome}`, segreto: password };
  });
}

async function account(conn: ReturnType<typeof apriDb>, io: Persona, id: number) {
  const [p] = await conn.select().from(staff).where(eq(staff.id, id));
  if (!p?.authUserId) throw new Avviso("Questa persona non ha un account di accesso.");
  if (p.id === io.id) throw new Avviso("Per il tuo account usa «Il mio spazio».");
  verificaGerarchia(io, p.ruolo);
  return { ...p, authUserId: p.authUserId };
}

export async function reimpostaPassword(dati: FormData) {
  return eseguiEsterno(HR, z.object({ id: idRiga }), dati, async ({ conn, io, dati }) => {
    const p = await account(conn, io, dati.id);
    const password = passwordProvvisoria();
    await gestisciAccount("set-user-password", { userId: p.authUserId, newPassword: password });
    await gestisciAccount("revoke-user-sessions", { userId: p.authUserId });
    return { messaggio: `Nuova password per ${p.nome}`, segreto: password };
  });
}

export async function impostaAttivo(dati: FormData) {
  return eseguiEsterno(HR, z.object({ id: idRiga, attivo: z.stringbool() }), dati, async ({ conn, io, dati }) => {
    const p = await account(conn, io, dati.id);
    // prima il database: è quello che blocca davvero le richieste
    await conn.update(staff).set({ attivo: dati.attivo }).where(eq(staff.id, p.id));
    await gestisciAccount(dati.attivo ? "unban-user" : "ban-user", { userId: p.authUserId }).catch((e) => console.error("Stato account non allineato su Neon Auth", e));
    return dati.attivo ? `${p.nome} può di nuovo accedere` : `Accesso disattivato per ${p.nome}`;
  });
}

/**
 * Sblocco di un account bloccato per troppi tentativi (#63). Possibile solo dopo la richiesta dell'utente;
 * vale anche per l'account del CEO, che altrimenti, se è l'unico CEO, non potrebbe più rientrare.
 */
export async function sbloccaAccount(dati: FormData) {
  return eseguiEsterno(HR, z.object({ id: idRiga }), dati, async ({ conn, io, dati }) => {
    const [p] = await conn.select().from(staff).where(eq(staff.id, dati.id));
    if (!p) throw new Avviso("Dipendente non trovato.");
    const indirizzo = p.email.toLowerCase();
    const [b] = await conn.select().from(blocchiAccesso).where(eq(blocchiAccesso.email, indirizzo));
    if (!b?.bloccatoPermanente) throw new Avviso(`L'account di ${p.nome} non è bloccato.`);
    if (!sbloccabile(b)) throw new Avviso(`Si può sbloccare solo dopo che ${p.nome} ha premuto «Richiedi sblocco» nella pagina di accesso.`);
    // azzera tentativi e blocchi; se nel frattempo qualcun altro l'ha già fatto, non c'è niente da fare
    if (!(await togliBlocco(conn, indirizzo))) throw new Avviso(`L'account di ${p.nome} è già stato sbloccato.`);
    if (p.authUserId) {
      try {
        // un account disattivato dall'HR resta bloccato anche su Neon Auth
        if (p.attivo) await gestisciAccount("unban-user", { userId: p.authUserId });
        await gestisciAccount("revoke-user-sessions", { userId: p.authUserId });
      } catch (e) {
        console.error("Sblocco non allineato su Neon Auth", e);
      }
    }
    await registraAccesso(conn, { email: indirizzo, staffId: p.id, esito: "Sblocco", nota: `Sbloccato da ${io.nome}` });
    return `Account di ${p.nome} sbloccato: può di nuovo accedere`;
  });
}

/* ---------- Ricerca rapida ---------- */

export type Trovato = { tipo: string; testo: string; href: string };

export async function cerca(domanda: string): Promise<Trovato[]> {
  const q = z.string().max(80).catch("").parse(domanda).trim();
  const conn = apriDb();
  const io = await trovaPersona(conn);
  if (!io || q.length < 2) return [];
  const simile = `%${q.replace(/[\\%_]/g, "\\$&")}%`;
  const se = <T>(sezione: string, query: () => Promise<T[]>) => (puoVedere(io.ruolo, sezione) ? query() : Promise.resolve([] as T[]));
  const miei = io.ruolo === "tec" ? or(eq(ordini.tecnicoId, io.id), isNull(ordini.tecnicoId)) : undefined;

  const [c, t, p, o, d, r, a] = await Promise.all([
    se("/clienti", () =>
      conn
        .select()
        .from(clienti)
        .where(or(ilike(clienti.nome, simile), ilike(clienti.email, simile), ilike(clienti.codice, simile), ilike(clienti.telefono, simile), ilike(clienti.piva, simile)))
        .limit(5),
    ),
    se("/trattative", () =>
      conn.select({ titolo: trattative.titolo, fase: trattative.fase, cliente: clienti.nome }).from(trattative).innerJoin(clienti, eq(clienti.id, trattative.clienteId)).where(or(ilike(trattative.titolo, simile), ilike(clienti.nome, simile))).limit(4),
    ),
    se("/preventivi", () => conn.select().from(preventivi).where(or(ilike(preventivi.codice, simile), ilike(preventivi.titolo, simile))).limit(5)),
    se("/ordini", () => conn.select().from(ordini).where(and(miei, or(ilike(ordini.codice, simile), ilike(ordini.titolo, simile)))).limit(5)),
    // i DDT li stampa chi vede l'inventario; il Tecnico vede solo i suoi ordini e non cerca bolle di altri
    io.ruolo === "tec" ? Promise.resolve([]) : se("/inventario", () => conn.select().from(ddt).where(or(ilike(ddt.numero, simile), ilike(ddt.destinatario, simile), ilike(ddt.tracking, simile))).limit(4)),
    se("/inventario", () =>
      conn.select({ codice: richiesteAcquisto.codice, stato: richiesteAcquisto.stato, articolo: articoli.nome }).from(richiesteAcquisto).innerJoin(articoli, eq(articoli.codice, richiesteAcquisto.articoloCodice)).where(or(ilike(richiesteAcquisto.codice, simile), ilike(articoli.nome, simile))).limit(3),
    ),
    se("/inventario", () => conn.select().from(articoli).where(or(ilike(articoli.codice, simile), ilike(articoli.nome, simile), ilike(articoli.ean, simile))).limit(5)),
  ]);
  return [
    ...c.map((x) => ({ tipo: "Cliente", testo: x.nome, href: `/clienti/${x.codice}` })),
    ...p.map((x) => ({ tipo: "Preventivo", testo: `${x.codice} · ${x.titolo}`, href: `/preventivi/${x.codice}` })),
    ...o.map((x) => ({ tipo: "Ordine", testo: `${x.codice} · ${x.titolo}`, href: `/ordini/${x.codice}` })),
    ...d.map((x) => ({ tipo: "DDT", testo: `${x.numero} · ${x.destinatario}`, href: `/stampa/ddt/${encodeURIComponent(x.numero)}` })),
    ...t.map((x) => ({ tipo: "Trattativa", testo: `${x.titolo} · ${x.cliente} (${x.fase})`, href: "/trattative" })),
    // prima andava all'elenco: ora apre la scheda dell'articolo
    ...a.map((x) => ({ tipo: "Articolo", testo: `${x.nome} · ${x.qty} pz`, href: `/inventario/${encodeURIComponent(x.codice)}` })),
    ...r.map((x) => ({ tipo: "Acquisto", testo: `${x.codice} · ${x.articolo} (${x.stato})`, href: "/inventario?tab=acquisti" })),
  ].slice(0, 14);
}
