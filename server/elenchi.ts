import "server-only";
import { type AnyColumn, type SQL, and, asc, desc, eq, gte, ilike, inArray, isNotNull, isNull, lt, lte, ne, not, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { articoli, clienti, logAttivita, movimenti, staff } from "@/db/schema";
import { OBBLIGATORI } from "@/lib/cliente";
import type { CATEGORIE_MAGAZZINO, CodiceMagazzino, StatoCliente } from "@/lib/dominio";
import { ALTRA_ATTIVITA, DA_IGNORARE, TIPI_ATTIVITA } from "@/lib/log";
import { sfoglia } from "@/lib/pagine";
import { IN_CATALOGO, fabbisogno, giacenzaIn, giacenzeMagazzini, mancantiIn } from "./magazzino";

/** Elenchi lunghi: filtri, conteggio e pagina li fa il database, qui arrivano solo le righe da mostrare. */

/** Testo da cercare così com'è: % e _ non sono caratteri speciali. */
export const simile = (testo: string) => `%${testo.replace(/[\\%_]/g, "\\$&")}%`;

/** Ogni parola scritta deve soddisfare la condizione, in qualunque ordine; senza parole non filtra. */
export const ogniParola = (testo: string, condizione: (parola: string) => SQL | undefined) => and(...testo.split(/\s+/).filter(Boolean).map(condizione));

/** Ogni parola scritta compare in almeno una delle colonne. */
export const contiene = (testo: string, ...colonne: AnyColumn[]) => ogniParola(testo, (parola) => or(...colonne.map((c) => ilike(c, simile(parola)))));

/** Articoli e clienti il cui nome contiene il testo: per cercare negli elenchi che ne mostrano solo il riferimento. */
export const articoliDi = (testo: string) => db().select({ codice: articoli.codice }).from(articoli).where(contiene(testo, articoli.nome));
export const clientiDi = (testo: string) => db().select({ id: clienti.id }).from(clienti).where(contiene(testo, clienti.nome));

type Categoria = (typeof CATEGORIE_MAGAZZINO)[number];

/* ---------- Magazzino ---------- */

export type FiltriGiacenze = { q: string; cat: Categoria | ""; scorta: boolean; archiviati: boolean };

export function elencoGiacenze(f: FiltriGiacenze, pagina?: string) {
  const dove = and(
    f.archiviati ? ne(articoli.tipo, "Servizio") : IN_CATALOGO,
    contiene(f.q, articoli.codice, articoli.nome, articoli.ean),
    f.cat ? eq(articoli.tipo, f.cat) : undefined,
    f.scorta ? lte(articoli.qty, articoli.soglia) : undefined,
  );
  return sfoglia(pagina, db().$count(articoli, dove), (limit, offset) =>
    db().query.articoli.findMany({ where: dove, with: { archiviatoDa: { columns: { nome: true } } }, orderBy: [asc(articoli.tipo), asc(articoli.nome), asc(articoli.codice)], limit, offset }),
  );
}

/** Cosa mostrare dell'inventario di un magazzino: di partenza ciò che contiene o che serve ai suoi ordini. */
export const STATI_INVENTARIO = [
  { valore: "", testo: "In questo magazzino" },
  { valore: "mancanti", testo: "Solo mancanti agli ordini" },
  { valore: "catalogo", testo: "Tutto il catalogo" },
] as const;

export type FiltriMagazzino = { q: string; cat: Categoria | ""; stato: (typeof STATI_INVENTARIO)[number]["valore"] };

/** Inventario di un solo magazzino, con i pezzi che servono lì e quelli presenti negli altri. */
export async function inventarioMagazzino(codice: CodiceMagazzino, servono: ReadonlyMap<string, number>, f: FiltriMagazzino, pagina?: string) {
  const conn = db();
  const { segnati, qui } = giacenzaIn(conn, codice);
  const dove = and(
    IN_CATALOGO,
    contiene(f.q, articoli.codice, articoli.nome, articoli.ean),
    f.cat ? eq(articoli.tipo, f.cat) : undefined,
    f.stato === "mancanti" ? inArray(articoli.codice, [...(await mancantiIn(conn, codice, servono)).keys()]) : undefined,
    f.stato === "" ? or(sql`${qui} <> 0`, inArray(articoli.codice, [...servono.keys()])) : undefined,
  );
  const conta = conn
    .select({ n: sql<number>`count(*)`.mapWith(Number) })
    .from(articoli)
    .leftJoin(segnati, eq(segnati.codice, articoli.codice))
    .where(dove)
    .then(([r]) => r.n);
  const { righe, ...p } = await sfoglia(pagina, conta, (limite, salta) =>
    conn
      .select({ codice: articoli.codice, nome: articoli.nome, tipo: articoli.tipo })
      .from(articoli)
      .leftJoin(segnati, eq(segnati.codice, articoli.codice))
      .where(dove)
      .orderBy(asc(articoli.tipo), asc(articoli.nome), asc(articoli.codice))
      .limit(limite)
      .offset(salta),
  );
  const giacenze = await giacenzeMagazzini(conn, righe.map((r) => r.codice));
  return { ...p, righe: righe.map((r) => ({ ...r, giacenze: giacenze.get(r.codice)!, servono: servono.get(r.codice) ?? 0 })) };
}

/** I pezzi di un articolo, magazzino per magazzino. */
export async function giacenzeArticolo(codice: string) {
  const [giacenze, servono] = await Promise.all([giacenzeMagazzini(db(), [codice]), fabbisogno(db())]);
  return [...giacenze.get(codice)!].map(([magazzino, qty]) => ({ magazzino, qty, servono: servono.get(magazzino)?.get(codice) ?? 0 }));
}

export function elencoMovimenti(q: string, pagina?: string) {
  const dove = ogniParola(q, (parola) =>
    or(
      contiene(parola, movimenti.causale, movimenti.articoloCodice),
      inArray(movimenti.articoloCodice, articoliDi(parola)),
      inArray(movimenti.staffId, db().select({ id: staff.id }).from(staff).where(contiene(parola, staff.nome))),
    ),
  );
  return sfoglia(pagina, db().$count(movimenti, dove), (limite, salta) =>
    db()
      .select({ id: movimenti.id, quando: movimenti.creatoIl, delta: movimenti.delta, causale: movimenti.causale, articolo: articoli.nome, codice: articoli.codice, chi: staff.nome })
      .from(movimenti)
      .innerJoin(articoli, eq(articoli.codice, movimenti.articoloCodice))
      .innerJoin(staff, eq(staff.id, movimenti.staffId))
      .where(dove)
      .orderBy(desc(movimenti.id))
      .limit(limite)
      .offset(salta),
  );
}

/* ---------- Clienti ---------- */

// le stesse regole di statoCliente (lib/cliente.ts), scritte per il database
const incompleto = or(...OBBLIGATORI.map((o) => and(sql`btrim(${clienti[o.campo]}) = ''`, o.per && eq(clienti.tipo, o.per))))!;
const PER_STATO: Record<StatoCliente, SQL> = {
  Disattivato: isNotNull(clienti.disattivatoIl),
  "Da completare": and(isNull(clienti.disattivatoIl), incompleto)!,
  Attivo: and(isNull(clienti.disattivatoIl), not(incompleto))!,
};

/** Clienti in uso o in archivio, anche di un solo stato. */
export function elencoClienti(f: { q: string; stato?: StatoCliente; archiviati: boolean }, pagina?: string) {
  const dove = and(
    f.archiviati ? isNotNull(clienti.archiviatoIl) : isNull(clienti.archiviatoIl),
    f.stato && PER_STATO[f.stato],
    contiene(f.q, clienti.nome, clienti.codice, clienti.email, clienti.telefono, clienti.indirizzo, clienti.piva, clienti.codiceFiscale),
  );
  return sfoglia(pagina, db().$count(clienti, dove), (limit, offset) =>
    db().query.clienti.findMany({ where: dove, with: { archiviatoDa: { columns: { nome: true } } }, orderBy: [asc(clienti.nome), asc(clienti.id)], limit, offset }),
  );
}

/** Quanti clienti ci sono in ogni scheda dell'elenco, senza leggerli. */
export async function contaClienti() {
  const inUso = isNull(clienti.archiviatoIl);
  const quanti = (dove: SQL) => sql<number>`count(*) filter (where ${dove})`.mapWith(Number);
  const [r] = await db()
    .select({
      tutti: quanti(inUso),
      archiviati: quanti(not(inUso)),
      Attivo: quanti(and(inUso, PER_STATO.Attivo)!),
      "Da completare": quanti(and(inUso, PER_STATO["Da completare"])!),
      Disattivato: quanti(and(inUso, PER_STATO.Disattivato)!),
    })
    .from(clienti);
  return r;
}

/* ---------- Log attività ---------- */

/** Tipo dell'attività calcolato dal database con le regole di lib/log.ts. */
const tipoNelLog = () => {
  const frase = DA_IGNORARE.reduce<SQL>((t, e) => sql`regexp_replace(${t}, ${e}, '', 'g')`, sql`${logAttivita.azione}`);
  return sql`case ${sql.join(TIPI_ATTIVITA.map((t) => sql`when ${frase} ~* ${t.frase} then ${t.tipo}`), sql` `)} else ${ALTRA_ATTIVITA.tipo} end`;
};

export function elencoLog(f: { archiviate: boolean; q: string; tipo?: string; staffId?: number; dal?: Date; prima?: Date }, pagina?: string) {
  const dove = and(
    f.archiviate ? isNotNull(logAttivita.archiviatoIl) : isNull(logAttivita.archiviatoIl),
    contiene(f.q, logAttivita.azione, logAttivita.nome),
    f.tipo ? sql`${tipoNelLog()} = ${f.tipo}` : undefined,
    f.staffId ? eq(logAttivita.staffId, f.staffId) : undefined,
    f.dal && gte(logAttivita.creatoIl, f.dal),
    f.prima && lt(logAttivita.creatoIl, f.prima),
  );
  return sfoglia(pagina, db().$count(logAttivita, dove), (limite, salta) =>
    db().select().from(logAttivita).where(dove).orderBy(desc(logAttivita.creatoIl), desc(logAttivita.id)).limit(limite).offset(salta),
  );
}
