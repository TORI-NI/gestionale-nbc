import type { Ruolo, Sezione } from "@/lib/dominio";
import { richiediPersona } from "@/lib/sessione";
import { type File, esportaCalendario, esportaClienti, esportaPreventivi, esportaValutazione, esportaVendite } from "@/server/esportazioni";

/** Ogni esportazione con la sezione che bisogna poter vedere per scaricarla. */
// `ruoli` restringe oltre la sezione: il Tecnico vede i preventivi ma non ne scarica costi e margini.
const ESPORTAZIONI: Record<string, { sezione: Sezione; ruoli?: Ruolo[]; crea: (p: URLSearchParams) => Promise<File> }> = {
  clienti: { sezione: "/clienti", crea: esportaClienti },
  preventivi: { sezione: "/preventivi", ruoli: ["ceo", "comm"], crea: esportaPreventivi },
  calendario: { sezione: "/calendario", crea: (p) => esportaCalendario(p.get("formato") === "ics" ? "ics" : "csv") },
  vendite: { sezione: "/analisi", crea: esportaVendite },
  valutazione: { sezione: "/analisi", crea: esportaValutazione },
};

export async function GET(richiesta: Request, { params }: { params: Promise<{ tipo: string }> }) {
  const { tipo } = await params;
  const voce = Object.hasOwn(ESPORTAZIONI, tipo) ? ESPORTAZIONI[tipo] : undefined;
  if (!voce) return new Response("Esportazione sconosciuta", { status: 404 });
  const io = await richiediPersona(voce.sezione);
  if (voce.ruoli && !voce.ruoli.includes(io.ruolo)) return new Response("Non autorizzato", { status: 403 });
  const { corpo, tipo: contenuto, nomeFile } = await voce.crea(new URL(richiesta.url).searchParams);
  return new Response(corpo, {
    headers: { "content-type": contenuto, "content-disposition": `attachment; filename="${nomeFile}"`, "cache-control": "no-store" },
  });
}
