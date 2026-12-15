import "server-only";

export type Email = { a: string[]; oggetto: string; testo: string; rispondiA?: string };

/**
 * Invio email (#63). Il servizio non è ancora scelto: se sono configurati RESEND_API_KEY ed
 * EMAIL_MITTENTE l'email parte con Resend, altrimenti non parte e resta la notifica nel gestionale.
 * Per cambiare servizio basta cambiare questa funzione. Restituisce true se l'email è partita.
 */
export async function inviaEmail({ a, oggetto, testo, rispondiA }: Email): Promise<boolean> {
  const chiave = process.env.RESEND_API_KEY;
  const mittente = process.env.EMAIL_MITTENTE;
  if (!chiave || !mittente || a.length === 0) return false;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${chiave}`, "content-type": "application/json" },
      body: JSON.stringify({ from: mittente, to: a, subject: oggetto, text: testo, ...(rispondiA && { reply_to: rispondiA }) }),
    });
    if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
    return true;
  } catch (e) {
    console.error("Email non inviata", e);
    return false;
  }
}
