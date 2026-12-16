import { and, asc, eq, ne } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ConteggioInventario } from "@/components/conteggio";
import { Testata } from "@/components/ui";
import { db } from "@/db";
import { articoli } from "@/db/schema";
import { giorno, oggi } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { confermaInventarioFisico } from "@/server/inventario";

export const metadata: Metadata = { title: "Inventario fisico" };

export default async function InventarioFisico() {
  const io = await richiediPersona("/inventario");
  if (io.ruolo !== "ceo" && io.ruolo !== "mag") notFound();
  const elenco = await db()
    .select({ codice: articoli.codice, nome: articoli.nome, qty: articoli.qty, ean: articoli.ean })
    .from(articoli)
    .where(and(ne(articoli.tipo, "Servizio"), eq(articoli.attivo, true)))
    .orderBy(asc(articoli.tipo), asc(articoli.nome));
  return (
    <>
      <Testata sezione="/inventario" briciole={[["Inventario fisico"]]} titolo={`Inventario fisico del ${giorno(oggi())}`} indietro="/inventario" sotto="Conta i pezzi sugli scaffali, controlla il riepilogo e conferma: le giacenze diventano uguali a quelle contate." />
      <ConteggioInventario articoli={elenco} azione={confermaInventarioFisico} />
    </>
  );
}
