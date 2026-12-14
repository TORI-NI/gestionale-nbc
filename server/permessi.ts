import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { permessi } from "@/db/schema";

/** Richieste di permesso con chi le ha chieste e chi le ha gestite; con `staffId` solo quelle di quella persona. */
export const richiestePermesso = (staffId?: number) =>
  db().query.permessi.findMany({
    where: staffId === undefined ? undefined : eq(permessi.staffId, staffId),
    with: { persona: true, decisoDa: { columns: { nome: true } } },
    orderBy: desc(permessi.id),
  });
