import { z } from "zod";
import { RUOLI, type Ruolo } from "./dominio";

/**
 * Accesso demo in un clic. Le credenziali restano in una variabile d'ambiente (segreto del Worker),
 * mai nel codice: DEMO_ACCOUNT='{"ceo":{"email":"…","password":"…"},…}'. Senza la variabile i
 * pulsanti non compaiono e l'accesso funziona solo con email e password.
 */
const schema = z.partialRecord(z.enum(RUOLI), z.object({ email: z.email(), password: z.string().min(1) }));
export type AccountDemo = z.infer<typeof schema>;

export function leggiAccountDemo(valore: string | undefined): AccountDemo {
  if (!valore) return {};
  try {
    const letto = schema.safeParse(JSON.parse(valore));
    if (letto.success) return letto.data;
    console.error("DEMO_ACCOUNT non valido", letto.error.issues);
  } catch {
    console.error("DEMO_ACCOUNT non è JSON valido");
  }
  return {};
}

/** Ruoli con un account demo, nell'ordine del flusso. Mai le password: solo cosa mostrare. */
export const ruoliDemo = (account: AccountDemo): Ruolo[] => RUOLI.filter((r) => account[r]);
