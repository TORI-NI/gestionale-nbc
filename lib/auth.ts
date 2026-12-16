import { createNeonAuth } from "@neon/auth/next/server";
import { headers } from "next/headers";

function richiesta(nome: string): string {
  const v = process.env[nome];
  if (!v) throw new Error(`Variabile d'ambiente mancante: ${nome}`);
  return v;
}

let istanza: ReturnType<typeof createNeonAuth> | undefined;

/** Creata al primo uso: durante la build le variabili d'ambiente non servono. */
export function auth() {
  istanza ??= createNeonAuth({
    baseUrl: richiesta("NEON_AUTH_BASE_URL"),
    cookies: {
      secret: richiesta("NEON_AUTH_COOKIE_SECRET"),
      // "strict" scollegherebbe chi arriva da un link ricevuto via email o chat
      sameSite: "lax",
    },
  });
  return istanza;
}

/**
 * Sessione letta mentre si prepara una pagina, dove i cookie non si possono scrivere: il rinnovo lo fa `proxy.ts`.
 * Se il servizio chiede comunque di cambiare un cookie, la sessione non vale più (scaduta o revocata) e si rientra
 * dall'accesso, invece di mostrare una pagina di errore.
 */
export async function leggiSessione() {
  try {
    return (await auth().getSession({ query: { disableRefresh: true } })).data;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Cookies can only be modified")) return null;
    throw e;
  }
}

/**
 * Gestione degli account (creazione, reset password, blocco). Nessun dipendente ha il ruolo admin su
 * Neon Auth: chi lo avesse potrebbe chiamare Neon direttamente e saltare le regole di questa app.
 * Le operazioni le fa un account di servizio, dopo che l'azione ha controllato chi la chiede.
 */
export async function gestisciAccount<T = unknown>(operazione: "create-user" | "remove-user" | "set-user-password" | "revoke-user-sessions" | "ban-user" | "unban-user", corpo: Record<string, string>): Promise<T> {
  const base = richiesta("NEON_AUTH_BASE_URL");
  const origin = (await headers()).get("origin") ?? "";
  const chiama = async (percorso: string, dati: object, cookie = "") => {
    const r = await fetch(`${base}/${percorso}`, { method: "POST", headers: { "content-type": "application/json", origin, cookie }, body: JSON.stringify(dati) });
    if (!r.ok) throw new Error(`Neon Auth ${percorso}: ${r.status} ${await r.text()}`);
    return r;
  };
  const accesso = await chiama("sign-in/email", { email: richiesta("NEON_AUTH_SERVIZIO_EMAIL"), password: richiesta("NEON_AUTH_SERVIZIO_PASSWORD") });
  const cookie = accesso.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
  try {
    return (await (await chiama(`admin/${operazione}`, corpo, cookie)).json()) as T;
  } finally {
    await chiama("sign-out", {}, cookie).catch((e) => console.error("Sessione di servizio non chiusa", e));
  }
}
