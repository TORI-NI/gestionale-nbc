import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { NuovoArticolo, Scansiona } from "@/components/articolo";
import { Link } from "@/components/link";
import { Testata } from "@/components/ui";
import { eanValido, normalizzaEan } from "@/lib/ean";
import { richiediPersona } from "@/lib/sessione";
import { articoloDaScansione } from "@/server/articolo";

export const metadata: Metadata = { title: "Scansione" };

export default async function Scansione({ searchParams }: { searchParams: Promise<{ ean?: string }> }) {
  const io = await richiediPersona("/inventario");
  const letto = ((await searchParams).ean ?? "").slice(0, 40);
  const trovato = await articoloDaScansione(letto);
  if (trovato) redirect(`/inventario/${encodeURIComponent(trovato.codice)}`);

  const ean = normalizzaEan(letto);
  const puoCreare = (io.ruolo === "ceo" || io.ruolo === "mag") && eanValido(ean);
  return (
    <>
      <Testata sezione="/inventario" briciole={[["Scansione"]]} titolo="Codice non trovato" indietro="/inventario">
        <Scansiona />
      </Testata>
      <div className="card empty">
        <p>
          {ean ? (
            <>
              Nessun articolo ha il codice <b>{ean}</b>.
            </>
          ) : (
            "Scansiona o scrivi un codice a barre."
          )}
        </p>
        {ean && !eanValido(ean) && <p className="small mut">Non sembra un EAN valido (8 o 13 cifre): prova a scansionarlo di nuovo.</p>}
        {puoCreare && (
          <>
            <p>Vuoi creare un nuovo articolo con questo codice a barre?</p>
            <NuovoArticolo ean={ean} bottone="+ Crea nuovo articolo" />
          </>
        )}
        <p style={{ marginTop: 12 }}>
          <Link href="/inventario">Torna all&apos;inventario</Link>
        </p>
      </div>
    </>
  );
}
