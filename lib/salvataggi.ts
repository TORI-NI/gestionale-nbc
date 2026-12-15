import type { staff } from "@/db/schema";

/** #62: ai salvataggi fermati risponde il CEO, oppure chi dell'Amministrazione ha la sua delega. */
export const puoGestireSalvataggi = (p: Pick<typeof staff.$inferSelect, "ruolo" | "delegaSalvataggi">) =>
  p.ruolo === "ceo" || (p.ruolo === "amm" && p.delegaSalvataggi);
