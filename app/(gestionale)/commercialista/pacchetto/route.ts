import { and, asc, eq, gte, inArray, lt } from "drizzle-orm";
import { db } from "@/db";
import { clienti, ddt, ordini, permessi, preventivi, preventivoRighe } from "@/db/schema";
import { AZIENDA, totali } from "@/lib/dominio";
import { confiniMese, isoData, oggi } from "@/lib/formato";
import { inizioGiornoRoma } from "@/lib/giorni-roma";
import { creaPacchetto, formatoPacchetto } from "@/lib/pacchetto";
import { richiediPersona } from "@/lib/sessione";

export async function GET(richiesta: Request) {
  await richiediPersona("/commercialista");
  const p = new URL(richiesta.url).searchParams;
  const richiesto = p.get("mese") ?? "";
  const periodo = /^\d{4}-(0[1-9]|1[0-2])$/.test(richiesto) ? richiesto : oggi().slice(0, 7);
  const { inizio, fine } = confiniMese(periodo);

  const [assenze, bolle, vendite] = await Promise.all([
    db().query.permessi.findMany({
      where: and(eq(permessi.stato, "Approvato"), lt(permessi.dal, fine), gte(permessi.al, inizio)),
      with: { persona: true },
      orderBy: asc(permessi.dal),
    }),
    db().select().from(ddt).where(and(gte(ddt.data, inizio), lt(ddt.data, fine))).orderBy(asc(ddt.numero)),
    // #72: un preventivo è accettato quando nasce il suo ordine
    db()
      .select({ id: preventivi.id, codice: preventivi.codice, accettatoIl: ordini.creatoIl, cliente: clienti })
      .from(preventivi)
      .innerJoin(ordini, eq(ordini.preventivoId, preventivi.id))
      .innerJoin(clienti, eq(clienti.id, preventivi.clienteId))
      .where(and(eq(preventivi.stato, "Accettato"), gte(ordini.creatoIl, inizioGiornoRoma(inizio)), lt(ordini.creatoIl, inizioGiornoRoma(fine))))
      .orderBy(asc(ordini.creatoIl)),
  ]);
  const righe = vendite.length ? await db().select().from(preventivoRighe).where(inArray(preventivoRighe.preventivoId, vendite.map((v) => v.id))) : [];

  const { corpo, tipo, nomeFile } = creaPacchetto(formatoPacchetto(p.get("formato")), {
    periodo,
    azienda: AZIENDA.nome,
    assenze: assenze.map((a) => ({ dipendente: a.persona.nome, tipo: a.tipo, dal: a.dal, al: a.al })),
    bolle: bolle.map((d) => ({ numero: d.numero, data: d.data, cliente: d.destinatario })),
    preventivi: vendite.map(({ id, codice, accettatoIl, cliente }) => {
      const { netto, iva, totale } = totali(righe.filter((r) => r.preventivoId === id));
      return { codice, data: isoData(accettatoIl), cliente: cliente.nome, pivaOCf: cliente.piva || cliente.codiceFiscale, sdi: cliente.sdi, imponibile: netto, iva, totale };
    }),
  });
  return new Response(corpo, {
    headers: { "content-type": tipo, "content-disposition": `attachment; filename="${nomeFile}"`, "cache-control": "no-store" },
  });
}
