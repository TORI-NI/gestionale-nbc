import { and, asc, eq, gte, lt } from "drizzle-orm";
import { db } from "@/db";
import { ddt, permessi } from "@/db/schema";
import { AZIENDA } from "@/lib/dominio";
import { confiniMese, oggi } from "@/lib/formato";
import { creaPacchetto, formatoPacchetto } from "@/lib/pacchetto";
import { richiediPersona } from "@/lib/sessione";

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

  const { corpo, tipo, nomeFile } = creaPacchetto(formatoPacchetto(p.get("formato")), {
    periodo,
    azienda: AZIENDA.nome,
    assenze: assenze.map((a) => ({ dipendente: a.persona.nome, tipo: a.tipo, dal: a.dal, al: a.al })),
    bolle: bolle.map((d) => ({ numero: d.numero, data: d.data, cliente: d.destinatario })),
  });
  return new Response(corpo, {
    headers: { "content-type": tipo, "content-disposition": `attachment; filename="${nomeFile}"`, "cache-control": "no-store" },
  });
}
