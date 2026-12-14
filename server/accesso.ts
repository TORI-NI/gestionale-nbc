"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth";
import type { Esito } from "@/lib/esito";
import { Avviso, TUTTI, email, eseguiEsterno, testo } from "./esegui";

const credenziali = z.object({ email, password: z.string().min(1) });

export async function accedi(dati: FormData): Promise<Esito> {
  const letto = credenziali.safeParse(Object.fromEntries(dati));
  if (!letto.success) return { ok: false, messaggio: "Inserisci email e password." };

  const { error } = await auth().signIn.email(letto.data);
  if (error) {
    // un errore del servizio non va spacciato per password sbagliata
    const sbagliate = error.status === 401 || error.status === 403 || error.status === 400;
    if (!sbagliate) console.error("Accesso non riuscito", error);
    return { ok: false, messaggio: sbagliate ? "Email o password non corretti." : "Servizio di accesso non raggiungibile. Riprova tra poco." };
  }
  return { ok: true, messaggio: "", vai: "/" };
}

export async function esci() {
  await auth().signOut();
  redirect("/accedi");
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
