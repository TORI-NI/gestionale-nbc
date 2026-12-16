import "server-only";
import { cookies } from "next/headers";
import { INATTIVITA_MS, MARGINE_SERVER_MS, inattivo } from "./accessi";

/**
 * Ultima attività dell'utente in questo browser (#63), in un cookie firmato: vale anche quando la
 * pagina è chiusa e non si può spostare in avanti senza il segreto del server.
 */
export const COOKIE_ATTIVITA = "ultima_attivita";

const codifica = new TextEncoder();
let chiave: CryptoKey | undefined;

/** Si conserva la chiave pronta, non la promessa: se la richiesta che l'ha creata viene interrotta, le altre la aspetterebbero per sempre. */
async function chiaveFirma() {
  const segreto = process.env.NEON_AUTH_COOKIE_SECRET;
  if (!segreto) throw new Error("Variabile d'ambiente mancante: NEON_AUTH_COOKIE_SECRET");
  chiave ??= await crypto.subtle.importKey("raw", codifica.encode("attivita:" + segreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
  return chiave;
}

const esadecimale = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

export async function firmaAttivita(utente: string, quando: number) {
  const firma = await crypto.subtle.sign("HMAC", await chiaveFirma(), codifica.encode(`${utente}.${quando}`));
  return `${quando}.${esadecimale(firma)}`;
}

/** Istante dell'ultima attività se il cookie è integro e appartiene a questo utente, altrimenti null. */
export async function leggiAttivita(utente: string, valore: string | undefined): Promise<number | null> {
  const [quando, firma] = (valore ?? "").split(".");
  if (!/^\d+$/.test(quando ?? "") || !/^[0-9a-f]{64}$/.test(firma ?? "")) return null;
  const coppie = firma.match(/../g)!.map((h) => parseInt(h, 16));
  const ok = await crypto.subtle.verify("HMAC", await chiaveFirma(), new Uint8Array(coppie), codifica.encode(`${utente}.${quando}`));
  return ok ? Number(quando) : null;
}

/** Da chiamare solo in azioni e route handler: le pagine non possono scrivere cookie. */
export async function segnaAttivita(utente: string, ora = Date.now()) {
  (await cookies()).set(COOKIE_ATTIVITA, await firmaAttivita(utente, ora), {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: Math.ceil((INATTIVITA_MS + MARGINE_SERVER_MS) / 1000),
  });
}

export async function cancellaAttivita() {
  (await cookies()).delete(COOKIE_ATTIVITA);
}

/** La sessione di questo utente è scaduta per inattività? */
export async function sessioneInattiva(utente: string, ora = Date.now()) {
  return inattivo(await leggiAttivita(utente, (await cookies()).get(COOKIE_ATTIVITA)?.value), ora);
}
