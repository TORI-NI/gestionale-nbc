import { relations, sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  CORRIERI,
  DECISIONI_MODIFICA,
  DIREZIONI_COMMERCIALISTA,
  FASI,
  RUOLI,
  STATI_ACQUISTO,
  STATI_ELIMINAZIONE,
  STATI_ORDINE,
  STATI_PERMESSO,
  STATI_PREVENTIVO,
  TIPI_ARTICOLO,
  TIPI_CLIENTE,
  TIPI_EVENTO,
  TIPI_RICHIESTA_CLIENTE,
  TUTTI_CANALI_CLIENTE,
} from "../lib/dominio";
import { ESITI_ACCESSO } from "../lib/accessi";
import { PRIORITA_ALERT } from "../lib/scadenze";

const id = () => integer("id").primaryKey().generatedAlwaysAsIdentity();
const euro = (nome: string) => numeric(nome, { precision: 12, scale: 2, mode: "number" });
const istante = (nome: string) => timestamp(nome, { withTimezone: true });
const creatoIl = () => istante("creato_il").notNull().defaultNow();
/**
 * #62: ultimo salvataggio della scheda, per fermare chi salva sopra una versione vecchia (server/esegui.ts).
 * Al millisecondo: il valore va e torna dal browser in un campo nascosto e deve restare identico.
 */
const ultimaModifica = () => ({
  aggiornatoIl: timestamp("aggiornato_il", { withTimezone: true, precision: 3 }).notNull().defaultNow(),
  aggiornatoDaId: integer("aggiornato_da_id").references(() => staff.id),
});
/** Scheda archiviata: sparisce dagli elenchi di lavoro, resta consultabile e si può ripristinare. */
const archiviazione = () => ({
  archiviatoIl: istante("archiviato_il"),
  archiviatoDaId: integer("archiviato_da_id").references(() => staff.id),
  motivoArchivio: text("motivo_archivio").notNull().default(""),
});

export const ruolo = pgEnum("ruolo", RUOLI);
export const tipoArticolo = pgEnum("tipo_articolo", TIPI_ARTICOLO);
export const tipoCliente = pgEnum("tipo_cliente", TIPI_CLIENTE);
export const canaleCliente = pgEnum("canale_cliente", TUTTI_CANALI_CLIENTE);
export const tipoRichiestaCliente = pgEnum("tipo_richiesta_cliente", TIPI_RICHIESTA_CLIENTE);
export const faseTrattativa = pgEnum("fase_trattativa", FASI.map((f) => f.id) as [string, ...string[]]);
export const statoPreventivo = pgEnum("stato_preventivo", STATI_PREVENTIVO);
export const statoOrdine = pgEnum("stato_ordine", STATI_ORDINE);
export const statoModifica = pgEnum("stato_modifica", DECISIONI_MODIFICA);
export const statoPermesso = pgEnum("stato_permesso", STATI_PERMESSO);
export const statoAcquisto = pgEnum("stato_acquisto", STATI_ACQUISTO);
export const tipoEvento = pgEnum("tipo_evento", TIPI_EVENTO);
export const prioritaAlert = pgEnum("priorita_alert", PRIORITA_ALERT);
export const corriere = pgEnum("corriere", CORRIERI);
export const direzione = pgEnum("direzione", DIREZIONI_COMMERCIALISTA);
export const esitoAccesso = pgEnum("esito_accesso", ESITI_ACCESSO);
// «Log» resta per le richieste di eliminazione già registrate: il log non si gestisce più dal gestionale (#96).
export const tipoScheda = pgEnum("tipo_scheda", ["Cliente", "Trattativa", "Evento", "Preventivo", "Log", "Articolo", "Ordine"]);
export const statoEliminazione = pgEnum("stato_eliminazione", STATI_ELIMINAZIONE);

/* ---------- Persone ---------- */

// L'identità (email, password, sessioni) sta in neon_auth.user, gestita da Neon.
// Qui ci sono il ruolo aziendale e i dati HR: senza una riga attiva non si entra.
export const staff = pgTable("staff", {
  id: id(),
  authUserId: uuid("auth_user_id").unique(),
  nome: text("nome").notNull(),
  ruolo: ruolo("ruolo").notNull(),
  qualifica: text("qualifica").notNull(),
  email: text("email").notNull().unique(),
  telefono: text("telefono").notNull().default(""),
  contratto: text("contratto").notNull().default(""),
  assuntoIl: date("assunto_il").notNull(),
  ferieResidue: integer("ferie_residue").notNull().default(0),
  // #62: persona dell'Amministrazione a cui il CEO delega la risposta ai salvataggi fermati
  delegaSalvataggi: boolean("delega_salvataggi").notNull().default(false),
  attivo: boolean("attivo").notNull().default(true),
});

/* ---------- Accessi (#63) ---------- */

// Tentativi e blocchi per email, anche di indirizzi che non sono nel personale: così il messaggio
// di blocco compare per qualunque email e non rivela quali account esistono.
export const blocchiAccesso = pgTable("blocchi_accesso", {
  email: text("email").primaryKey(),
  tentativiFalliti: integer("tentativi_falliti").notNull().default(0),
  bloccatoFinoA: istante("bloccato_fino_a"),
  bloccatoPermanente: boolean("bloccato_permanente").notNull().default(false),
  bloccatoIl: istante("bloccato_il"), // quando è scattato il blocco permanente
  sbloccoRichiestoIl: istante("sblocco_richiesto_il"),
  aggiornatoIl: istante("aggiornato_il").notNull().defaultNow(),
});

// Registro accessi: entrate, uscite, errori, blocchi, richieste e sblocchi. Mai le password.
export const registroAccessi = pgTable(
  "registro_accessi",
  {
    id: id(),
    email: text("email").notNull(),
    staffId: integer("staff_id").references(() => staff.id),
    esito: esitoAccesso("esito").notNull(),
    nota: text("nota").notNull().default(""),
    ip: text("ip").notNull().default(""),
    creatoIl: creatoIl(),
  },
  (t) => [index().on(t.creatoIl, t.id), index().on(t.email, t.creatoIl)],
);

/* ---------- Commerciale ---------- */

// Omonimi ammessi; partita IVA e codice fiscale invece sono unici (vuoto = non indicato).
export const clienti = pgTable(
  "clienti",
  {
    id: id(),
    codice: text("codice").notNull().unique(),
    tipo: tipoCliente("tipo").notNull(),
    nome: text("nome").notNull(),
    piva: text("piva").notNull().default(""),
    codiceFiscale: text("codice_fiscale").notNull().default(""),
    sdi: text("sdi").notNull().default(""),
    telefono: text("telefono").notNull().default(""),
    email: text("email").notNull(),
    indirizzo: text("indirizzo").notNull().default(""),
    // #64: da dove arriva il cliente; i clienti già presenti restano «Non indicato»
    canale: canaleCliente("canale").notNull().default("Non indicato"),
    // #61: commerciale di riferimento: cura anagrafica e recapiti
    responsabileId: integer("responsabile_id").notNull().references(() => staff.id),
    // #64: disattivazione logica (RF17); un cliente con trattative, preventivi o ordini non si cancella mai
    // #95: non più usate, i clienti disattivati sono passati in archivio (migrazione 0016). Da togliere dopo la verifica dei dati online.
    disattivatoIl: istante("disattivato_il"),
    disattivatoDaId: integer("disattivato_da_id").references(() => staff.id),
    motivoDisattivazione: text("motivo_disattivazione").notNull().default(""),
    creatoIl: creatoIl(),
    ...ultimaModifica(),
    ...archiviazione(),
  },
  (t) => [
    uniqueIndex("clienti_piva_unica").on(t.piva).where(sql`${t.piva} <> ''`),
    uniqueIndex("clienti_codice_fiscale_unico").on(t.codiceFiscale).where(sql`${t.codiceFiscale} <> ''`),
  ],
);

/** #64: l'Amministrazione chiede di disattivare un cliente, un commerciale di riattivarlo; decide il CEO. */
export const richiesteCliente = pgTable(
  "richieste_cliente",
  {
    id: id(),
    clienteId: integer("cliente_id").notNull().references(() => clienti.id),
    tipo: tipoRichiestaCliente("tipo").notNull(),
    richiedenteId: integer("richiedente_id").notNull().references(() => staff.id),
    motivo: text("motivo").notNull(),
    stato: statoModifica("stato").notNull().default("In attesa CEO"),
    decisoDaId: integer("deciso_da_id").references(() => staff.id),
    decisoIl: istante("deciso_il"),
    commento: text("commento").notNull().default(""),
    creatoIl: creatoIl(),
  },
  // una sola richiesta in attesa per cliente
  (t) => [uniqueIndex("richieste_cliente_una_aperta").on(t.clienteId).where(sql`${t.stato} = 'In attesa CEO'`)],
);

/** #61: cambio di partita IVA o codice fiscale di un cliente con ordini, in attesa del CEO. */
export const modificheFiscali = pgTable(
  "modifiche_fiscali",
  {
    id: id(),
    clienteId: integer("cliente_id").notNull().references(() => clienti.id),
    campo: text("campo").notNull(), // "piva" o "codiceFiscale"
    prima: text("prima").notNull(),
    nuovo: text("nuovo").notNull(),
    richiedenteId: integer("richiedente_id").notNull().references(() => staff.id),
    stato: statoModifica("stato").notNull().default("In attesa CEO"),
    decisoDaId: integer("deciso_da_id").references(() => staff.id),
    decisoIl: istante("deciso_il"),
    commento: text("commento").notNull().default(""),
    creatoIl: creatoIl(),
  },
  (t) => [uniqueIndex("modifiche_fiscali_una_aperta").on(t.clienteId, t.campo).where(sql`${t.stato} = 'In attesa CEO'`)],
);

export const trattative = pgTable(
  "trattative",
  {
    id: id(),
    clienteId: integer("cliente_id").notNull().references(() => clienti.id),
    titolo: text("titolo").notNull(),
    fase: faseTrattativa("fase").notNull().default("contatto"),
    valore: euro("valore").notNull().default(0),
    responsabileId: integer("responsabile_id").notNull().references(() => staff.id),
    prossimaAzione: text("prossima_azione").notNull().default(""),
    entro: date("entro"),
    creatoIl: creatoIl(),
    ...ultimaModifica(),
    ...archiviazione(),
  },
  (t) => [index().on(t.clienteId)],
);

export const articoli = pgTable(
  "articoli",
  {
    codice: text("codice").primaryKey(),
    nome: text("nome").notNull(),
    tipo: tipoArticolo("tipo").notNull(),
    costo: euro("costo").notNull(),
    prezzo: euro("prezzo").notNull(),
    qty: integer("qty").notNull().default(0),
    soglia: integer("soglia").notNull().default(0),
    // falso = articolo archiviato: sparisce da inventario e nuovi preventivi, ma resta nello storico
    attivo: boolean("attivo").notNull().default(true),
    // codice a barre del produttore (EAN-8/13); facoltativo, ma mai uguale tra due articoli
    ean: text("ean").unique(),
    ...ultimaModifica(),
    ...archiviazione(),
  },
  (t) => [check("articoli_qty_non_negativa", sql`${t.qty} >= 0`)],
);

export const preventivi = pgTable(
  "preventivi",
  {
    id: id(),
    codice: text("codice").notNull().unique(),
    clienteId: integer("cliente_id").notNull().references(() => clienti.id),
    // trattativa da cui nasce il preventivo (facoltativa, stesso cliente): invio e accettazione ne aggiornano la fase
    trattativaId: integer("trattativa_id").references(() => trattative.id, { onDelete: "set null" }),
    responsabileId: integer("responsabile_id").notNull().references(() => staff.id),
    titolo: text("titolo").notNull(),
    stato: statoPreventivo("stato").notNull().default("Bozza"),
    versione: integer("versione").notNull().default(1),
    motivoCeo: text("motivo_ceo").notNull().default(""),
    // #37: scadenza con promemoria configurabile; l'alert si calcola da questi dati (lib/scadenze.ts)
    scadenza: date("scadenza"),
    promemoriaGiorni: integer("promemoria_giorni").notNull().default(3),
    priorita: prioritaAlert("priorita").notNull().default("Media"),
    notaScadenza: text("nota_scadenza").notNull().default(""),
    // ultimo stato dell'alert già notificato al responsabile: evita di avvisare due volte
    avvisoScadenza: text("avviso_scadenza").notNull().default(""),
    // #109: quando è partito l'ultimo invio al cliente e quando il cliente ha risposto, per il tempo di decisione
    inviatoIl: istante("inviato_il"),
    decisoIl: istante("deciso_il"),
    creatoIl: creatoIl(),
    ...ultimaModifica(),
    ...archiviazione(),
  },
  (t) => [index().on(t.clienteId), index().on(t.trattativaId), index().on(t.stato), check("preventivi_promemoria", sql`${t.promemoriaGiorni} between 0 and 60`)],
);

// Descrizione, prezzo e costo sono copiati dal catalogo quando si aggiunge la voce:
// un cambio di listino non deve alterare i preventivi già fatti.
// Senza articolo è una voce personalizzata: descrizione e prezzi sono scritti a mano e non tocca il magazzino.
export const preventivoRighe = pgTable(
  "preventivo_righe",
  {
    id: id(),
    preventivoId: integer("preventivo_id").notNull().references(() => preventivi.id, { onDelete: "cascade" }),
    articoloCodice: text("articolo_codice").references(() => articoli.codice),
    // vale solo per le voci personalizzate: delle altre lo dice il catalogo
    servizio: boolean("servizio").notNull().default(false),
    descrizione: text("descrizione").notNull(),
    prezzo: euro("prezzo").notNull(),
    costo: euro("costo").notNull(),
    qty: integer("qty").notNull(),
    sconto: numeric("sconto", { precision: 5, scale: 2, mode: "number" }).notNull().default(0),
    ...ultimaModifica(),
  },
  (t) => [
    uniqueIndex().on(t.preventivoId, t.articoloCodice),
    check("preventivo_righe_qty", sql`${t.qty} >= 1`),
    check("preventivo_righe_sconto", sql`${t.sconto} between 0 and 100`),
  ],
);

// #70: i modelli conservano articolo, quantità e sconto; prezzo e descrizione arrivano dal listino corrente.
// Una voce personalizzata non è a listino: per lei il modello conserva anche descrizione, prezzo e costo.
export const modelliPreventivo = pgTable("modelli_preventivo", {
  id: id(),
  nome: text("nome").notNull().unique(),
  descrizione: text("descrizione").notNull().default(""),
  creatoDa: integer("creato_da").notNull().references(() => staff.id),
  creatoIl: creatoIl(),
});

export const modelloRighe = pgTable(
  "modello_righe",
  {
    id: id(),
    modelloId: integer("modello_id").notNull().references(() => modelliPreventivo.id, { onDelete: "cascade" }),
    articoloCodice: text("articolo_codice").references(() => articoli.codice),
    servizio: boolean("servizio").notNull().default(false),
    descrizione: text("descrizione").notNull().default(""),
    prezzo: euro("prezzo").notNull().default(0),
    costo: euro("costo").notNull().default(0),
    qty: integer("qty").notNull(),
    sconto: numeric("sconto", { precision: 5, scale: 2, mode: "number" }).notNull().default(0),
  },
  (t) => [
    uniqueIndex().on(t.modelloId, t.articoloCodice),
    check("modello_righe_qty", sql`${t.qty} >= 1`),
    check("modello_righe_sconto", sql`${t.sconto} between 0 and 100`),
  ],
);

/** #61: nuova scadenza oltre i 30 giorni o di un preventivo scaduto, in attesa del CEO. */
export const richiesteProroga = pgTable(
  "richieste_proroga",
  {
    id: id(),
    preventivoId: integer("preventivo_id").notNull().references(() => preventivi.id),
    scadenzaPrima: date("scadenza_prima"),
    scadenzaNuova: date("scadenza_nuova").notNull(),
    motivo: text("motivo").notNull().default(""),
    richiedenteId: integer("richiedente_id").notNull().references(() => staff.id),
    stato: statoModifica("stato").notNull().default("In attesa CEO"),
    decisoDaId: integer("deciso_da_id").references(() => staff.id),
    decisoIl: istante("deciso_il"),
    commento: text("commento").notNull().default(""),
    creatoIl: creatoIl(),
  },
  (t) => [uniqueIndex("richieste_proroga_una_aperta").on(t.preventivoId).where(sql`${t.stato} = 'In attesa CEO'`)],
);

/* ---------- Operativo ---------- */

export const ordini = pgTable(
  "ordini",
  {
    id: id(),
    codice: text("codice").notNull().unique(),
    // unique: un preventivo accettato genera un solo ordine
    preventivoId: integer("preventivo_id").unique().references(() => preventivi.id),
    clienteId: integer("cliente_id").notNull().references(() => clienti.id),
    titolo: text("titolo").notNull(),
    stato: statoOrdine("stato").notNull().default("Da preparare"),
    tecnicoId: integer("tecnico_id").references(() => staff.id),
    corriere: corriere("corriere"),
    tracking: text("tracking").notNull().default(""),
    noteTecniche: text("note_tecniche").notNull().default(""),
    // valorizzato quando i pezzi sono stati scaricati dal magazzino
    prelevatoIl: istante("prelevato_il"),
    // #106: codice segreto del link pubblico per il cliente (vuoto = link non ancora creato) e nota che il cliente vede
    codicePubblico: text("codice_pubblico").unique(),
    notaCliente: text("nota_cliente").notNull().default(""),
    notaClienteIl: istante("nota_cliente_il"),
    creatoIl: creatoIl(),
    ...ultimaModifica(),
    ...archiviazione(),
  },
  (t) => [index().on(t.clienteId), index().on(t.tecnicoId), index().on(t.stato)],
);

export const ordineRighe = pgTable(
  "ordine_righe",
  {
    id: id(),
    ordineId: integer("ordine_id").notNull().references(() => ordini.id, { onDelete: "cascade" }),
    // vuoto per le voci personalizzate del preventivo, come in preventivo_righe
    articoloCodice: text("articolo_codice").references(() => articoli.codice),
    servizio: boolean("servizio").notNull().default(false),
    descrizione: text("descrizione").notNull(),
    qty: integer("qty").notNull(),
    pronto: boolean("pronto").notNull().default(false),
    seriali: text("seriali").notNull().default(""),
    // il tecnico segnala il pezzo mancante: la riga resta «In attesa pezzo» finché non arriva
    mancanteIl: istante("mancante_il"),
    mancanteDaId: integer("mancante_da_id").references(() => staff.id),
    mancanteMotivo: text("mancante_motivo").notNull().default(""),
    mancanteQty: integer("mancante_qty"),
    mancanteNota: text("mancante_nota").notNull().default(""),
    // data indicata dal magazzino
    arrivoPrevisto: date("arrivo_previsto"),
    ...ultimaModifica(),
  },
  (t) => [index().on(t.ordineId), check("ordine_righe_mancante_qty_positiva", sql`${t.mancanteQty} is null or ${t.mancanteQty} > 0`)],
);

export const richiesteModifica = pgTable("richieste_modifica", {
  id: id(),
  codice: text("codice").notNull().unique(),
  ordineId: integer("ordine_id").notNull().references(() => ordini.id),
  richiedenteId: integer("richiedente_id").notNull().references(() => staff.id),
  oggetto: text("oggetto").notNull(),
  impatto: text("impatto").notNull(),
  stato: statoModifica("stato").notNull().default("In attesa CEO"),
  creatoIl: creatoIl(),
});

// Intestazione copiata dal cliente: un DDT emesso non cambia più.
export const ddt = pgTable("ddt", {
  id: id(),
  numero: text("numero").notNull().unique(),
  data: date("data").notNull(),
  ordineId: integer("ordine_id").unique().references(() => ordini.id),
  destinatario: text("destinatario").notNull(),
  indirizzo: text("indirizzo").notNull(),
  corriere: corriere("corriere"),
  tracking: text("tracking").notNull().default(""),
  causale: text("causale").notNull().default("Vendita"),
  colli: integer("colli").notNull().default(1),
  peso: numeric("peso", { precision: 8, scale: 2, mode: "number" }).notNull().default(0),
});

export const ddtRighe = pgTable("ddt_righe", {
  id: id(),
  ddtId: integer("ddt_id").notNull().references(() => ddt.id, { onDelete: "cascade" }),
  descrizione: text("descrizione").notNull(),
  qty: integer("qty").notNull(),
});

export const movimenti = pgTable(
  "movimenti_magazzino",
  {
    id: id(),
    articoloCodice: text("articolo_codice").notNull().references(() => articoli.codice),
    delta: integer("delta").notNull(),
    causale: text("causale").notNull(),
    ordineId: integer("ordine_id").references(() => ordini.id),
    staffId: integer("staff_id").notNull().references(() => staff.id),
    creatoIl: creatoIl(),
  },
  (t) => [index().on(t.articoloCodice, t.creatoIl)],
);

// Il magazzino chiede di comprare un articolo; CEO o Amministrazione approvano; all'arrivo la giacenza sale.
export const richiesteAcquisto = pgTable(
  "richieste_acquisto",
  {
    id: id(),
    codice: text("codice").notNull().unique(),
    articoloCodice: text("articolo_codice").notNull().references(() => articoli.codice),
    qty: integer("qty").notNull(),
    nota: text("nota").notNull().default(""),
    stato: statoAcquisto("stato").notNull().default("In attesa"),
    richiedenteId: integer("richiedente_id").notNull().references(() => staff.id),
    decisoDaId: integer("deciso_da_id").references(() => staff.id),
    motivo: text("motivo").notNull().default(""),
    qtyArrivata: integer("qty_arrivata"),
    creatoIl: creatoIl(),
    aggiornatoIl: istante("aggiornato_il").notNull().defaultNow(),
  },
  (t) => [
    index().on(t.stato),
    check("richieste_acquisto_qty_positiva", sql`${t.qty} > 0`),
    check("richieste_acquisto_arrivo_positivo", sql`${t.qtyArrivata} is null or ${t.qtyArrivata} > 0`),
  ],
);

/* ---------- Calendario, HR e comunicazioni ---------- */

export const eventi = pgTable(
  "eventi",
  {
    id: id(),
    data: date("data").notNull(),
    ora: time("ora", { precision: 0 }).notNull(),
    titolo: text("titolo").notNull(),
    tipo: tipoEvento("tipo").notNull(),
    staffId: integer("staff_id").notNull().references(() => staff.id),
    clienteId: integer("cliente_id").references(() => clienti.id),
    ...archiviazione(),
  },
  (t) => [index().on(t.data)],
);

export const permessi = pgTable(
  "permessi",
  {
    id: id(),
    codice: text("codice").notNull().unique(),
    staffId: integer("staff_id").notNull().references(() => staff.id),
    tipo: text("tipo").notNull(),
    dal: date("dal").notNull(),
    al: date("al").notNull(),
    motivo: text("motivo").notNull().default(""),
    stato: statoPermesso("stato").notNull().default("In attesa"),
    decisoDaId: integer("deciso_da_id").references(() => staff.id),
    creatoIl: creatoIl(),
  },
  (t) => [index().on(t.staffId), check("permessi_periodo", sql`${t.al} >= ${t.dal}`)],
);

export const bustePaga = pgTable(
  "buste_paga",
  {
    id: id(),
    staffId: integer("staff_id").notNull().references(() => staff.id),
    mese: date("mese").notNull(), // primo giorno del mese
    netto: euro("netto").notNull(),
    file: text("file").notNull(),
    pubblicataIl: date("pubblicata_il").notNull(),
    lettaIl: istante("letta_il"),
  },
  (t) => [uniqueIndex().on(t.staffId, t.mese)],
);

export const documenti = pgTable("documenti", {
  id: id(),
  titolo: text("titolo").notNull(),
  tipo: text("tipo").notNull(),
  data: date("data").notNull(),
});

export const comunicazioni = pgTable("comunicazioni", {
  id: id(),
  titolo: text("titolo").notNull(),
  testo: text("testo").notNull(),
  autoreId: integer("autore_id").notNull().references(() => staff.id),
  creatoIl: creatoIl(),
});

export const comunicazioniLetture = pgTable(
  "comunicazioni_letture",
  {
    comunicazioneId: integer("comunicazione_id").notNull().references(() => comunicazioni.id, { onDelete: "cascade" }),
    staffId: integer("staff_id").notNull().references(() => staff.id),
    lettaIl: istante("letta_il").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.comunicazioneId, t.staffId] })],
);

export const commercialistaLog = pgTable("commercialista_log", {
  id: id(),
  data: date("data").notNull(),
  direzione: direzione("direzione").notNull(),
  oggetto: text("oggetto").notNull(),
});

/* ---------- Trasversali ---------- */

export const notifiche = pgTable(
  "notifiche",
  {
    id: id(),
    staffId: integer("staff_id").notNull().references(() => staff.id),
    testo: text("testo").notNull(),
    href: text("href").notNull(),
    lettaIl: istante("letta_il"),
    creatoIl: creatoIl(),
  },
  (t) => [index().on(t.staffId, t.creatoIl)],
);

// Cronologia di clienti, preventivi e ordini: ogni riga appartiene a uno solo dei tre.
export const storico = pgTable(
  "storico",
  {
    id: id(),
    clienteId: integer("cliente_id").references(() => clienti.id),
    preventivoId: integer("preventivo_id").references(() => preventivi.id),
    ordineId: integer("ordine_id").references(() => ordini.id),
    testo: text("testo").notNull(),
    autore: text("autore").notNull(),
    creatoIl: creatoIl(),
  },
  (t) => [
    index().on(t.clienteId),
    index().on(t.preventivoId),
    index().on(t.ordineId),
    check("storico_un_solo_padre", sql`num_nonnulls(${t.clienteId}, ${t.preventivoId}, ${t.ordineId}) = 1`),
  ],
);

// Numerazione progressiva senza buchi (preventivi, ordini, DDT…).
export const contatori = pgTable("contatori", {
  chiave: text("chiave").primaryKey(),
  valore: integer("valore").notNull(),
});

/* ---------- Registro delle attività ---------- */

export const logAttivita = pgTable(
  "log_attivita",
  {
    id: id(),
    staffId: integer("staff_id").notNull().references(() => staff.id),
    nome: text("nome").notNull(),
    ruolo: ruolo("ruolo").notNull(),
    azione: text("azione").notNull(),
    creatoIl: creatoIl(),
    ...archiviazione(),
  },
  (t) => [index().on(t.creatoIl, t.id), index().on(t.staffId, t.creatoIl)],
);

/* ---------- Eliminazioni ---------- */

// Registro di tutte le eliminazioni: chi l'ha chiesta, perché e cosa ha deciso il CEO.
// Nessuna chiave esterna verso la scheda: dopo l'approvazione non esiste più, restano nome e motivo.
export const richiesteEliminazione = pgTable(
  "richieste_eliminazione",
  {
    id: id(),
    tipo: tipoScheda("tipo").notNull(),
    // id della scheda (codice per gli articoli); per il log più attività nella stessa richiesta
    riferimenti: text("riferimenti").array().notNull(),
    nome: text("nome").notNull(),
    href: text("href").notNull(),
    richiedenteId: integer("richiedente_id").notNull().references(() => staff.id),
    motivo: text("motivo").notNull(),
    stato: statoEliminazione("stato").notNull().default("In attesa CEO"),
    decisoDaId: integer("deciso_da_id").references(() => staff.id),
    decisoIl: istante("deciso_il"),
    commento: text("commento").notNull().default(""),
    // solo dopo il sì del CEO: quando diventa definitiva, e se la scheda era già in archivio
    eseguiIl: istante("esegui_il"),
    eraArchiviata: boolean("era_archiviata").notNull().default(false),
    creatoIl: creatoIl(),
  },
  (t) => [uniqueIndex("richieste_eliminazione_una_aperta").on(t.tipo, t.riferimenti).where(sql`${t.stato} in ('In attesa CEO', 'Programmata')`)],
);

/* ---------- Salvataggi fermati (#62) ---------- */

// Un salvataggio fermato perché un'altra persona aveva già salvato la scheda.
// Il CEO (o chi ha la sua delega) risponde ai due colleghi e lo segna come gestito.
export const salvataggiFermati = pgTable(
  "salvataggi_fermati",
  {
    id: id(),
    scheda: text("scheda").notNull(),
    href: text("href").notNull(),
    primoId: integer("primo_id").references(() => staff.id),
    primoIl: istante("primo_il").notNull(),
    secondoId: integer("secondo_id").notNull().references(() => staff.id),
    campi: text("campi").notNull().default(""),
    creatoIl: creatoIl(),
    risposta: text("risposta").notNull().default(""),
    gestitoIl: istante("gestito_il"),
    gestitoDaId: integer("gestito_da_id").references(() => staff.id),
  },
  (t) => [index().on(t.creatoIl)],
);

/* ---------- Relazioni per db.query ---------- */

export const clientiRel = relations(clienti, ({ one }) => ({
  disattivatoDa: one(staff, { fields: [clienti.disattivatoDaId], references: [staff.id] }),
  responsabile: one(staff, { fields: [clienti.responsabileId], references: [staff.id] }),
  archiviatoDa: one(staff, { fields: [clienti.archiviatoDaId], references: [staff.id] }),
}));
export const articoliRel = relations(articoli, ({ one }) => ({
  archiviatoDa: one(staff, { fields: [articoli.archiviatoDaId], references: [staff.id] }),
}));
export const modificheFiscaliRel = relations(modificheFiscali, ({ one }) => ({
  cliente: one(clienti, { fields: [modificheFiscali.clienteId], references: [clienti.id] }),
  richiedente: one(staff, { fields: [modificheFiscali.richiedenteId], references: [staff.id] }),
}));
export const richiesteProrogaRel = relations(richiesteProroga, ({ one }) => ({
  preventivo: one(preventivi, { fields: [richiesteProroga.preventivoId], references: [preventivi.id] }),
  richiedente: one(staff, { fields: [richiesteProroga.richiedenteId], references: [staff.id] }),
}));
export const richiesteClienteRel = relations(richiesteCliente, ({ one }) => ({
  cliente: one(clienti, { fields: [richiesteCliente.clienteId], references: [clienti.id] }),
  richiedente: one(staff, { fields: [richiesteCliente.richiedenteId], references: [staff.id] }),
  decisoDa: one(staff, { fields: [richiesteCliente.decisoDaId], references: [staff.id] }),
}));
export const richiesteEliminazioneRel = relations(richiesteEliminazione, ({ one }) => ({
  richiedente: one(staff, { fields: [richiesteEliminazione.richiedenteId], references: [staff.id] }),
  decisoDa: one(staff, { fields: [richiesteEliminazione.decisoDaId], references: [staff.id] }),
}));
export const trattativeRel = relations(trattative, ({ one, many }) => ({
  cliente: one(clienti, { fields: [trattative.clienteId], references: [clienti.id] }),
  preventivi: many(preventivi),
  responsabile: one(staff, { fields: [trattative.responsabileId], references: [staff.id] }),
  archiviatoDa: one(staff, { fields: [trattative.archiviatoDaId], references: [staff.id] }),
}));
export const preventiviRel = relations(preventivi, ({ one, many }) => ({
  cliente: one(clienti, { fields: [preventivi.clienteId], references: [clienti.id] }),
  trattativa: one(trattative, { fields: [preventivi.trattativaId], references: [trattative.id] }),
  responsabile: one(staff, { fields: [preventivi.responsabileId], references: [staff.id] }),
  archiviatoDa: one(staff, { fields: [preventivi.archiviatoDaId], references: [staff.id] }),
  righe: many(preventivoRighe),
  storico: many(storico),
}));
export const preventivoRigheRel = relations(preventivoRighe, ({ one }) => ({
  preventivo: one(preventivi, { fields: [preventivoRighe.preventivoId], references: [preventivi.id] }),
}));
export const modelliPreventivoRel = relations(modelliPreventivo, ({ one, many }) => ({
  autore: one(staff, { fields: [modelliPreventivo.creatoDa], references: [staff.id] }),
  righe: many(modelloRighe),
}));
export const modelloRigheRel = relations(modelloRighe, ({ one }) => ({
  modello: one(modelliPreventivo, { fields: [modelloRighe.modelloId], references: [modelliPreventivo.id] }),
}));
export const ordiniRel = relations(ordini, ({ one, many }) => ({
  cliente: one(clienti, { fields: [ordini.clienteId], references: [clienti.id] }),
  preventivo: one(preventivi, { fields: [ordini.preventivoId], references: [preventivi.id] }),
  tecnico: one(staff, { fields: [ordini.tecnicoId], references: [staff.id] }),
  archiviatoDa: one(staff, { fields: [ordini.archiviatoDaId], references: [staff.id] }),
  ddt: one(ddt, { fields: [ordini.id], references: [ddt.ordineId] }),
  righe: many(ordineRighe),
  storico: many(storico),
}));
export const ordineRigheRel = relations(ordineRighe, ({ one }) => ({
  ordine: one(ordini, { fields: [ordineRighe.ordineId], references: [ordini.id] }),
  segnalatoDa: one(staff, { fields: [ordineRighe.mancanteDaId], references: [staff.id] }),
}));
export const richiesteModificaRel = relations(richiesteModifica, ({ one }) => ({
  ordine: one(ordini, { fields: [richiesteModifica.ordineId], references: [ordini.id] }),
  richiedente: one(staff, { fields: [richiesteModifica.richiedenteId], references: [staff.id] }),
}));
export const richiesteAcquistoRel = relations(richiesteAcquisto, ({ one }) => ({
  articolo: one(articoli, { fields: [richiesteAcquisto.articoloCodice], references: [articoli.codice] }),
  richiedente: one(staff, { fields: [richiesteAcquisto.richiedenteId], references: [staff.id] }),
}));
export const ddtRel = relations(ddt, ({ many }) => ({ righe: many(ddtRighe) }));
export const ddtRigheRel = relations(ddtRighe, ({ one }) => ({
  ddt: one(ddt, { fields: [ddtRighe.ddtId], references: [ddt.id] }),
}));
export const eventiRel = relations(eventi, ({ one }) => ({
  persona: one(staff, { fields: [eventi.staffId], references: [staff.id] }),
  cliente: one(clienti, { fields: [eventi.clienteId], references: [clienti.id] }),
  archiviatoDa: one(staff, { fields: [eventi.archiviatoDaId], references: [staff.id] }),
}));
export const permessiRel = relations(permessi, ({ one }) => ({
  persona: one(staff, { fields: [permessi.staffId], references: [staff.id] }),
  // chi ha approvato o rifiutato la richiesta (#10)
  decisoDa: one(staff, { fields: [permessi.decisoDaId], references: [staff.id] }),
}));
export const bustePagaRel = relations(bustePaga, ({ one }) => ({
  persona: one(staff, { fields: [bustePaga.staffId], references: [staff.id] }),
}));
export const comunicazioniRel = relations(comunicazioni, ({ one, many }) => ({
  autore: one(staff, { fields: [comunicazioni.autoreId], references: [staff.id] }),
  letture: many(comunicazioniLetture),
}));
export const comunicazioniLettureRel = relations(comunicazioniLetture, ({ one }) => ({
  comunicazione: one(comunicazioni, {
    fields: [comunicazioniLetture.comunicazioneId],
    references: [comunicazioni.id],
  }),
}));
export const storicoRel = relations(storico, ({ one }) => ({
  preventivo: one(preventivi, { fields: [storico.preventivoId], references: [preventivi.id] }),
  ordine: one(ordini, { fields: [storico.ordineId], references: [ordini.id] }),
}));
export const registroAccessiRel = relations(registroAccessi, ({ one }) => ({
  persona: one(staff, { fields: [registroAccessi.staffId], references: [staff.id] }),
}));
