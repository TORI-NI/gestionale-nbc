import { and, asc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { ddt, permessi } from "@/db/schema";
import { AZIENDA } from "@/lib/dominio";
import { confiniMese, mese, oggi } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";

// Le virgolette proteggono i separatori; l'apice iniziale evita che Excel esegua un testo come formula.
const cella = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replaceAll('"', '""')}"`;

export async function GET(richiesta: Request) {
  await richiediPersona("/commercialista");
  const p = new URL(richiesta.url).searchParams;
  const richiesto = p.get("mese") ?? "";
  const periodo = /^\d{4}-(0[1-9]|1[0-2])$/.test(richiesto) ? richiesto : oggi().slice(0, 7);
  const { inizio, fine } = confiniMese(periodo);

  const [assenze, bolle] = await Promise.all([
    db().query.permessi.findMany({
      where: and(eq(permessi.stato, "Approvato"), lt(permessi.dal, fine), gte(permessi.al, inizio)),
      with: { persona: true },
      orderBy: asc(permessi.dal),
    }),
    db().select().from(ddt).where(and(gte(ddt.data, inizio), lt(ddt.data, fine))).orderBy(asc(ddt.numero)),
  ]);

  const csv = p.get("formato") === "csv";
  const corpo = csv
    ? "﻿" +
      [["Dipendente", "Tipo", "Dal", "Al"], ...assenze.map((a) => [a.persona.nome, a.tipo, a.dal, a.al])].map((r) => r.map(cella).join(";")).join("\r\n")
    : JSON.stringify(
        {
          periodo: mese(periodo),
          azienda: AZIENDA.nome,
          permessi_e_ferie_approvati: assenze.map((a) => ({ dipendente: a.persona.nome, tipo: a.tipo, dal: a.dal, al: a.al })),
          ddt_emessi: bolle.map((d) => ({ numero: d.numero, data: d.data, cliente: d.destinatario })),
        },
        null,
        2,
      );
  return new Response(corpo, {
    headers: {
      "content-type": csv ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="pacchetto-${periodo}.${csv ? "csv" : "json"}"`,
      "cache-control": "no-store",
    },
  });
}
