// Vocabolario e regole dell'azienda. Nessuna dipendenza: usato da schema, server e interfaccia.

export const RUOLI = ["ceo", "comm", "mag", "tec", "amm"] as const;
export type Ruolo = (typeof RUOLI)[number];

export const NOME_RUOLO: Record<Ruolo, string> = {
  ceo: "CEO · Validatore finale",
  comm: "Commerciale",
  mag: "Magazziniere",
  tec: "Tecnico",
  amm: "Amministrazione",
};

export const TIPI_CLIENTE = ["Azienda", "Privato"] as const;

/** Da dove arriva il cliente (#64). «Non indicato» vale solo per i clienti registrati prima di questo campo. */
export const CANALI_CLIENTE = ["Telefono", "Email", "WhatsApp", "Negozio", "Sito web", "Passaparola", "Altro"] as const;
export const CANALE_NON_INDICATO = "Non indicato";
export const TUTTI_CANALI_CLIENTE = [...CANALI_CLIENTE, CANALE_NON_INDICATO] as const;

/** Stato del cliente (#64): si calcola dai dati, non si salva. */
export const STATI_CLIENTE = ["Da completare", "Attivo"] as const;
export type StatoCliente = (typeof STATI_CLIENTE)[number];

/** Richieste al CEO sullo stato del cliente (#64): l'Amministrazione chiede di disattivare, un commerciale di riattivare. */
export const TIPI_RICHIESTA_CLIENTE = ["Disattivazione", "Riattivazione"] as const;
export type TipoRichiestaCliente = (typeof TIPI_RICHIESTA_CLIENTE)[number];
export const TIPI_ARTICOLO = ["Componente", "Periferica", "Software", "Computer", "Servizio"] as const;
// I servizi non hanno giacenza: non compaiono in inventario. "Computer" = prodotto finito (portatili, desktop, workstation).
export const CATEGORIE_MAGAZZINO = TIPI_ARTICOLO.filter((t) => t !== "Servizio");
export const TIPI_EVENTO = ["Appuntamento", "Installazione", "Consegna", "Amministrazione"] as const;
export const TIPI_PERMESSO = ["Permesso (2 ore)", "Permesso (4 ore)", "Ferie (1 giorno)", "Ferie (più giorni)"] as const;
export const CORRIERI = ["BRT", "DHL", "GLS", "UPS", "Ritiro in sede"] as const;

/**
 * Magazzini dell'attività (#76). Il codice finisce nella causale dei movimenti e non si cambia mai;
 * nome e indirizzo sì. Le giacenze di ogni magazzino si calcolano dai movimenti (lib/magazzini.ts).
 */
export const CENTRALE = "CENTRALE";
export const MAGAZZINI = [
  { codice: CENTRALE, nome: "Magazzino centrale", indirizzo: "Via dell'Esempio 1, 50100 Firenze", collegatoA: null },
  { codice: "NEG-FI", nome: "Negozio Firenze", indirizzo: "Via dei Negozi 10, 50100 Firenze", collegatoA: CENTRALE },
  { codice: "NEG-PO", nome: "Negozio Prato", indirizzo: "Via dei Negozi 20, 59100 Prato", collegatoA: CENTRALE },
] as const;
export type CodiceMagazzino = (typeof MAGAZZINI)[number]["codice"];
export const CODICI_MAGAZZINO = MAGAZZINI.map((m) => m.codice) as [CodiceMagazzino, ...CodiceMagazzino[]];
export const nomeMagazzino = (codice: string) => MAGAZZINI.find((m) => m.codice === codice)?.nome ?? codice;
export const DIREZIONI_COMMERCIALISTA = ["Inviato", "Ricevuto"] as const;

export const FASI = [
  { id: "contatto", nome: "Primo contatto" },
  { id: "valutazione", nome: "Analisi setup" },
  { id: "preventivo", nome: "Preventivo inviato" },
  { id: "vinta", nome: "Vinta" },
  { id: "persa", nome: "Persa" },
] as const;

/** Le trattative concluse non si riaprono tramite il Kanban. */
export function transizioneTrattativaConsentita(da: string, a: string): boolean {
  if (!FASI.some((f) => f.id === da) || !FASI.some((f) => f.id === a)) return false;
  if (da === a) return true;
  return da !== "vinta" && da !== "persa";
}

export const trattativaConclusa = (fase: string) => fase === "vinta" || fase === "persa";

/**
 * Fase della trattativa collegata dopo un passo del suo preventivo, o null se resta com'è:
 * l'invio la porta a «Preventivo inviato» (mai indietro), l'accettazione la chiude come «Vinta».
 */
export function faseDopoPreventivo(fase: string, passo: "inviato" | "accettato" | "rifiutato", altriInCorso = false): string | null {
  if (trattativaConclusa(fase)) return null;
  if (passo === "accettato") return "vinta";
  // #105: il no del cliente chiude la trattativa solo se non le resta un altro preventivo da giocare
  if (passo === "rifiutato") return altriInCorso ? null : "persa";
  return fase === "contatto" || fase === "valutazione" ? "preventivo" : null;
}

/**
 * Controllo su ogni cambio di fase fatto a mano: dice perché non si può fare, o null se va bene.
 * La fase e i preventivi collegati devono raccontare la stessa cosa; quelli in archivio non contano, se non accettati.
 */
export function bloccoFase(da: string, a: string, collegati: readonly { codice: string; stato: StatoPreventivo; archiviato?: boolean }[]): string | null {
  if (da === a) return null;
  if (!transizioneTrattativaConsentita(da, a)) return "Una trattativa conclusa non può essere spostata.";
  const accettato = collegati.find((p) => p.stato === "Accettato");
  if (accettato) return a === "vinta" ? null : `Il cliente ha già accettato ${accettato.codice}: la trattativa può solo passare a «Vinta».`;
  const validi = collegati.filter((p) => !p.archiviato);
  // una vendita può chiudersi senza preventivo, ma «Preventivo inviato» ne presuppone uno
  if (!validi.length) return a === "preventivo" ? "Nessun preventivo collegato: collega quello inviato al cliente, o creane uno dalla trattativa." : null;
  const [primo] = validi;
  if (a === "vinta") return validi.length === 1 ? `${primo.codice} è «${primo.stato}»: la trattativa è vinta quando il cliente accetta il preventivo.` : "Il cliente non ha ancora accettato nessuno dei preventivi collegati: la trattativa è vinta quando ne accetta uno.";
  if (a === "preventivo" && !validi.some((p) => p.stato === "Inviato")) return validi.length === 1 ? `${primo.codice} è «${primo.stato}»: prima va segnato come inviato al cliente.` : "Nessuno dei preventivi collegati è stato inviato: prima ne va segnato uno come inviato al cliente.";
  return null;
}

/** «Rifiutato» è il no del CEO (il preventivo torna modificabile); «Non accettato» è il no del cliente (#105). */
export const STATI_PREVENTIVO = ["Bozza", "In approvazione CEO", "Approvato", "Inviato", "Accettato", "Rifiutato", "Non accettato"] as const;
export const PREVENTIVI_IN_CORSO: StatoPreventivo[] = ["Bozza", "In approvazione CEO", "Approvato", "Inviato"];
/** Come si legge lo stato nelle pagine: il no del CEO non si confonde con quello del cliente. */
export const nomeStatoPreventivo = (stato: string) => (stato === "Rifiutato" ? "Respinto dal CEO" : stato);
export type StatoPreventivo = (typeof STATI_PREVENTIVO)[number];

export const STATI_ORDINE = ["Da preparare", "Assegnato al tecnico", "In assemblaggio", "Test & collaudo", "Pronto / Spedito"] as const;
export type StatoOrdine = (typeof STATI_ORDINE)[number];

export const STATI_PERMESSO = ["In attesa", "Approvato", "Rifiutato"] as const;
export const DECISIONI_MODIFICA = ["In attesa CEO", "Approvata", "Rifiutata"] as const;

/* ---------- Archivio ed eliminazioni ---------- */

/** Schede che si possono archiviare ed eliminare; l'eliminazione passa sempre dal CEO (server/archivio.ts). */
export const TIPI_SCHEDA = ["Cliente", "Trattativa", "Evento", "Preventivo", "Articolo", "Ordine"] as const;
export type TipoScheda = (typeof TIPI_SCHEDA)[number];

/** «Programmata» = approvata dal CEO, che fino alla data prevista può ancora annullarla. */
export const STATI_ELIMINAZIONE = ["In attesa CEO", "Programmata", "Approvata", "Rifiutata", "Annullata"] as const;
export type StatoEliminazione = (typeof STATI_ELIMINAZIONE)[number];
/** Giorni tra l'approvazione del CEO e l'eliminazione vera: fino ad allora può ripensarci. */
export const GIORNI_RIPENSAMENTO = 30;

/** Con questo motivo la spiegazione a parole è obbligatoria. */
export const ALTRO_MOTIVO = "Altro";
/** Motivi tra cui scegliere quando si archivia: dicono al CEO perché la scheda è uscita dal lavoro. */
export const MOTIVI_ARCHIVIO: Record<TipoScheda, readonly string[]> = {
  Cliente: ["Non compra più", "Passato a un concorrente", "Attività cessata", "Doppione", "Dati errati o di prova", ALTRO_MOTIVO],
  Trattativa: ["Il cliente non risponde", "Progetto rimandato", "Conclusa, non serve più in elenco", "Doppione", "Dati errati o di prova", ALTRO_MOTIVO],
  Evento: ["Già svolto", "Annullato", "Doppione", "Dati errati o di prova", ALTRO_MOTIVO],
  Preventivo: ["Sostituito da un nuovo preventivo", "Il cliente ha rinunciato", "Scaduto", "Concluso, non serve più in elenco", "Doppione", "Dati errati o di prova", ALTRO_MOTIVO],
  Articolo: ["Fuori produzione", "Non lo vendiamo più", "Sostituito da un altro articolo", "Doppione", "Dati errati o di prova", ALTRO_MOTIVO],
  Ordine: ["Spedito e chiuso", "Ritirato dal cliente", "Doppione", "Dati errati o di prova", ALTRO_MOTIVO],
};

/* ---------- Richieste di acquisto ---------- */

export const STATI_ACQUISTO = ["In attesa", "Approvata", "Ordinata", "Arrivata", "Rifiutata"] as const;
export type StatoAcquisto = (typeof STATI_ACQUISTO)[number];

/** Chi chiede l'acquisto (magazzino), chi lo approva, chi segna l'ordine al fornitore e chi registra l'arrivo. */
export const RUOLI_ACQUISTO = {
  richiedi: ["ceo", "mag"],
  decidi: ["ceo", "amm"],
  ordina: ["ceo", "amm", "mag"],
  arrivo: ["ceo", "mag"],
} as const satisfies Record<string, readonly Ruolo[]>;
export type PassoAcquisto = Exclude<keyof typeof RUOLI_ACQUISTO, "richiedi">;

const PASSO_DA_STATO: Partial<Record<StatoAcquisto, PassoAcquisto>> = { "In attesa": "decidi", Approvata: "ordina", Ordinata: "arrivo" };

/** Il prossimo passo di una richiesta, se tocca a questo ruolo. */
export function passoAcquisto(stato: StatoAcquisto, ruolo: Ruolo): PassoAcquisto | null {
  const passo = PASSO_DA_STATO[stato];
  return passo && (RUOLI_ACQUISTO[passo] as readonly Ruolo[]).includes(ruolo) ? passo : null;
}

/* ---------- Pezzi mancanti in assemblaggio ---------- */

export const MOTIVI_MANCANTE = ["Non trovato in magazzino", "Difettoso all'apertura", "Modello sbagliato"] as const;

/** Chi avvisa il tecnico quando segnala un pezzo mancante. */
export const AVVISI_MANCANTE = {
  entrambi: { testo: "Magazzino e CEO", ruoli: ["mag", "ceo"] },
  mag: { testo: "Solo Magazzino", ruoli: ["mag"] },
  ceo: { testo: "Solo CEO", ruoli: ["ceo"] },
} as const satisfies Record<string, { testo: string; ruoli: readonly Ruolo[] }>;
export type AvvisoMancante = keyof typeof AVVISI_MANCANTE;

/** Destinatari del task con l'elenco dei pezzi mancanti per l'assemblaggio. */
export const RUOLI_TASK_PEZZI = ["mag", "amm"] as const satisfies readonly Ruolo[];

export type Disponibilita = { stato: "Prelevato" | "Disponibile" | "Impegnato" | "Mancante" | "Servizio" | "Fuori catalogo"; colore: Colore };

/**
 * Disponibilità di un pezzo della distinta.
 * `fuoriCatalogo`: voce personalizzata del preventivo, che il magazzino non conta e non scarica.
 * `inCodaPrima`: pezzi dello stesso articolo che servono a ordini aperti, non ancora prelevati e creati prima di questo.
 */
export function disponibilita(r: { fuoriCatalogo?: boolean; servizio: boolean; segnalato: boolean; prelevato: boolean; qty: number; giacenza: number; inCodaPrima: number }): Disponibilita {
  if (r.servizio) return { stato: "Servizio", colore: "gry" };
  if (r.segnalato) return { stato: "Mancante", colore: "red" };
  if (r.fuoriCatalogo) return { stato: "Fuori catalogo", colore: "blu" };
  if (r.prelevato) return { stato: "Prelevato", colore: "grn" };
  if (r.giacenza < r.qty) return { stato: "Mancante", colore: "red" };
  if (r.giacenza - r.inCodaPrima < r.qty) return { stato: "Impegnato", colore: "amb" };
  return { stato: "Disponibile", colore: "grn" };
}

// Azienda inventata: nessun nome, indirizzo o partita IVA di aziende reali.
export const AZIENDA = {
  nome: "GestionaleToriniDemo S.r.l.",
  indirizzo: "Via dell'Esempio 1, 50100 Firenze",
  piva: "00000000000",
};

/** Oltre questa percentuale di sconto il preventivo passa dal CEO. */
export const SOGLIA_SCONTO = 8;
export const ALIQUOTA_IVA = 0.22;

/* ---------- Permessi per sezione ---------- */

export const SEZIONI = {
  "/approvazioni": ["ceo"],
  "/clienti": ["ceo", "comm", "amm"],
  "/trattative": ["ceo", "comm"],
  "/preventivi": ["ceo", "comm", "tec"],
  "/analisi": ["ceo", "comm", "amm"],
  "/calendario": RUOLI,
  "/ordini": ["ceo", "comm", "mag", "tec"],
  "/inventario": ["ceo", "mag", "tec", "amm"],
  "/hr": ["ceo", "amm"],
  "/commercialista": ["ceo", "amm"],
  "/spazio": RUOLI,
} as const satisfies Record<string, readonly Ruolo[]>;
export type Sezione = keyof typeof SEZIONI;

export function puoVedere(ruolo: Ruolo, href: string): boolean {
  const radice = "/" + (href.split(/[/?#]/)[1] ?? "");
  if (radice === "/") return true;
  const ammessi: readonly Ruolo[] | undefined = SEZIONI[radice as Sezione];
  return ammessi?.includes(ruolo) ?? false;
}

/* ---------- Calcoli preventivo ---------- */

const centesimi = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type RigaPrezzo = { prezzo: number; costo: number; qty: number; sconto: number };

export const subtotale = (r: RigaPrezzo) => centesimi(r.prezzo * r.qty * (1 - r.sconto / 100));

export function totali(righe: RigaPrezzo[]) {
  const netto = centesimi(righe.reduce((s, r) => s + subtotale(r), 0));
  const costo = centesimi(righe.reduce((s, r) => s + r.costo * r.qty, 0));
  const iva = centesimi(netto * ALIQUOTA_IVA);
  return {
    netto,
    iva,
    totale: centesimi(netto + iva),
    margine: netto > 0 ? ((netto - costo) / netto) * 100 : 0,
    scontoMassimo: Math.max(0, ...righe.map((r) => r.sconto)),
  };
}

/* ---------- Colori dei tag ---------- */

export type Colore = "amb" | "grn" | "red" | "blu" | "vio" | "gry";

const COLORE_STATO: Record<string, Colore> = {
  Bozza: "gry",
  "In approvazione CEO": "amb",
  Approvato: "grn",
  Inviato: "vio",
  Accettato: "grn",
  Rifiutato: "red",
  "Non accettato": "red",
  "Da preparare": "amb",
  "Assegnato al tecnico": "blu",
  "In assemblaggio": "vio",
  "Test & collaudo": "vio",
  "Pronto / Spedito": "grn",
  "In attesa": "amb",
  Ordinata: "blu",
  Arrivata: "grn",
  Approvata: "grn",
  Rifiutata: "red",
  "In attesa pezzo": "amb",
  "Da completare": "amb",
  Attivo: "grn",
};
export const coloreStato = (stato: string): Colore => COLORE_STATO[stato] ?? "gry";
