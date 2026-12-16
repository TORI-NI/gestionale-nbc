"use server";
import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { apriDb } from "@/db";
import { staff } from "@/db/schema";
import { type Blocco, MESSAGGI } from "@/lib/accessi";
import { leggiAccountDemo } from "@/lib/demo";
import { RUOLI } from "@/lib/dominio";
import { cancellaAttivita, segnaAttivita } from "@/lib/attivita";
import { auth, gestisciAccount } from "@/lib/auth";
import { inviaEmail } from "@/lib/email";
import type { Esito } from "@/lib/esito";
import { istante } from "@/lib/formato";
import { avvisaAmministratori, azzeraTentativi, bloccoCorrente, contaErrore, personaDaEmail, registraAccesso, registraRichiesta } from "./blocchi";
import { Avviso, TUTTI, email, eseguiEsterno, testo } from "./esegui";

const credenziali = z.object({ email, password: z.string().min(1) });

async function indirizzoIp() {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0].trim() ?? "";
}

/** Stessa risposta per ogni email, esistente o no: il messaggio non deve rivelare quali account ci sono. */
const rifiuto = (blocco: Blocco): Esito =>
  blocco === "permanente"
    ? { ok: false, messaggio: MESSAGGI.permanente, sblocco: true }
    : { ok: false, messaggio: blocco === "temporaneo" ? MESSAGGI.temporaneo : MESSAGGI.errate };

export async function accedi(dati: FormData): Promise<Esito> {
  const letto = credenziali.safeParse(Object.fromEntries(dati));
  if (!letto.success) return { ok: false, messaggio: "Inserisci email e password." };

  const conn = apriDb();
  const indirizzo = letto.data.email;
  const [persona, ip] = await Promise.all([personaDaEmail(conn, indirizzo), indirizzoIp()]);
  const registra = (esito: Parameters<typeof registraAccesso>[1]["esito"], nota = "") => registraAccesso(conn, { email: indirizzo, staffId: persona?.id, esito, nota, ip });

  // prima di chiedere la password a Neon Auth: un account bloccato non può nemmeno provarla
  const blocco = await bloccoCorrente(conn, indirizzo);
  if (blocco !== "libero") {
    await registra("Rifiutato: account bloccato", blocco === "permanente" ? "Blocco permanente" : "Blocco temporaneo in corso");
    return rifiuto(blocco);
  }

  const { data, error } = await auth().signIn.email(letto.data);
  if (error) {
    // un errore del servizio non va spacciato per password sbagliata
    const sbagliate = error.status === 401 || error.status === 403 || error.status === 400;
    if (!sbagliate) {
      console.error("Accesso non riuscito", error);
      return { ok: false, messaggio: "Servizio di accesso non raggiungibile. Riprova tra poco." };
    }
    await registra("Password errata");
    const nuovo = await contaErrore(conn, indirizzo);
    if (nuovo === "temporaneo") await registra("Blocco temporaneo", "5 password sbagliate: accesso sospeso per 5 minuti");
    if (nuovo === "permanente") {
      await registra("Blocco permanente", "Nuovo errore entro 15 minuti dalla fine del blocco temporaneo");
      // anche su Neon Auth, così l'account non entra nemmeno chiamando il servizio direttamente
      if (persona?.authUserId) await gestisciAccount("ban-user", { userId: persona.authUserId }).catch((e) => console.error("Blocco non applicato su Neon Auth", e));
    }
    return rifiuto(nuovo);
  }

  await azzeraTentativi(conn, indirizzo);
  await registra("Accesso");
  // l'ultima attività parte da adesso: senza, la sessione risulterebbe già scaduta
  if (data?.user) await segnaAttivita(data.user.id);
  return { ok: true, messaggio: "", vai: "/" };
}

/**
 * Accesso demo in un clic: la password la legge il server da DEMO_ACCOUNT, il browser manda solo il ruolo.
 * Passa da `accedi`, quindi registro accessi e blocchi restano gli stessi di un accesso normale.
 */
export async function accediDemo(dati: FormData): Promise<Esito> {
  const ruolo = z.enum(RUOLI).safeParse(dati.get("ruolo"));
  const account = ruolo.success ? leggiAccountDemo(process.env.DEMO_ACCOUNT)[ruolo.data] : undefined;
  if (!account) return { ok: false, messaggio: "Accesso demo non disponibile per questo ruolo." };
  const credenziali = new FormData();
  credenziali.set("email", account.email);
  credenziali.set("password", account.password);
  return accedi(credenziali);
}

/** Uscita registrata a nome di chi ha la sessione; non deve mai impedire di uscire. */
async function chiudiSessione(esito: "Uscita" | "Sessione scaduta") {
  try {
    const { data } = await auth().getSession();
    if (data?.user) {
      const conn = apriDb();
      const [io] = await conn.select().from(staff).where(eq(staff.authUserId, data.user.id));
      await registraAccesso(conn, { email: data.user.email, staffId: io?.id, esito, ip: await indirizzoIp() });
    }
  } catch (e) {
    console.error("Uscita non registrata", e);
  }
  await auth().signOut();
  await cancellaAttivita();
}

export async function esci() {
  await chiudiSessione("Uscita");
  redirect("/accedi");
}

/** Chiamata dalla pagina dopo 20 minuti senza clic né tasti. */
export async function esciPerInattivita() {
  await chiudiSessione("Sessione scaduta");
  redirect("/accedi?scaduta=1");
}

/**
 * Dalla pagina di accesso, senza login: avvisa gli amministratori che l'account bloccato chiede lo sblocco.
 * Risponde sempre allo stesso modo, così non si scopre se un account esiste o è bloccato.
 */
export async function richiediSblocco(dati: FormData): Promise<Esito> {
  const letto = z.object({ email }).safeParse(Object.fromEntries(dati));
  if (!letto.success) return { ok: false, messaggio: "Scrivi la tua email aziendale." };
  const indirizzo = letto.data.email;
  const conn = apriDb();
  const ora = new Date();
  // solo per il personale: per un'email sconosciuta non c'è niente da sbloccare, ma la risposta è la stessa
  const persona = await personaDaEmail(conn, indirizzo);
  if (persona && (await registraRichiesta(conn, indirizzo, ora))) {
    const avvisati = await avvisaAmministratori(conn, persona.id, `Richiesta di sblocco account da ${persona.nome}`, "/hr?tab=accessi");
    const inviata = await inviaEmail({
      a: avvisati.map((a) => a.email),
      oggetto: `Richiesta di sblocco account: ${persona.nome}`,
      testo: [
        `${persona.nome} (${persona.email}) chiede di sbloccare il suo account del gestionale.`,
        `L'account è stato bloccato per troppi tentativi di accesso sbagliati. Richiesta inviata il ${istante(ora)}.`,
        "",
        "Per sbloccarlo: HR, Buste paga & Permessi → Accessi bloccati → Sblocca.",
      ].join("\n"),
      rispondiA: persona.email,
    });
    const nota = `Notifica a ${avvisati.length} amministratori, ${inviata ? "email inviata" : "email non inviata (servizio non configurato)"}`;
    await registraAccesso(conn, { email: indirizzo, staffId: persona.id, esito: "Richiesta sblocco", nota, ip: await indirizzoIp() });
  }
  return { ok: true, messaggio: MESSAGGI.richiesta };
}

export async function cambiaTema(tema: "light" | "dark") {
  (await cookies()).set("tema", tema === "dark" ? "dark" : "light", { path: "/", maxAge: 31_536_000, sameSite: "lax" });
}

const PASSWORD_MIN = 10;

export async function cambiaPassword(dati: FormData) {
  const schema = z
    .object({
      attuale: testo("Password attuale", 128),
      nuova: z.string().min(PASSWORD_MIN, `La nuova password deve avere almeno ${PASSWORD_MIN} caratteri`).max(128),
      conferma: z.string(),
    })
    .refine((d) => d.nuova === d.conferma, "Le due password nuove non coincidono");
  return eseguiEsterno(TUTTI, schema, dati, async ({ dati }) => {
    const { error } = await auth().changePassword({ currentPassword: dati.attuale, newPassword: dati.nuova, revokeOtherSessions: true });
    if (error) throw new Avviso("La password attuale non è corretta.");
    return "Password aggiornata. Gli altri dispositivi sono stati scollegati.";
  });
}
