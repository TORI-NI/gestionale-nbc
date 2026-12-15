import { sessioneInattiva, segnaAttivita } from "@/lib/attivita";
import { auth } from "@/lib/auth";

const risposta = (attiva: boolean) => Response.json({ attiva }, { status: attiva ? 200 : 401, headers: { "cache-control": "no-store" } });

/**
 * La pagina aperta segnala clic e tasti (al massimo ogni 30 secondi): sposta in avanti l'ultima
 * attività (#63). Una sessione già scaduta non si può riaprire da qui.
 */
export async function POST() {
  const { data } = await auth().getSession();
  if (!data?.user || (await sessioneInattiva(data.user.id))) return risposta(false);
  await segnaAttivita(data.user.id);
  return risposta(true);
}
