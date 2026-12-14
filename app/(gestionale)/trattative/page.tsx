import { asc, desc } from "drizzle-orm";
import type { Metadata } from "next";
import { FinestraModulo } from "@/components/azioni";
import { Kanban } from "@/components/trattative";
import { Campo, Scelta, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti, trattative } from "@/db/schema";
import { aggiungiGiorni, euro, oggi } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { puoModificareTrattativa } from "@/lib/permessi-trattative";
import { creaTrattativa } from "@/server/commerciale";

export const metadata: Metadata = { title: "Trattative" };

export default async function Trattative() {
  const io = await richiediPersona("/trattative");
  const [elenco, anagrafiche] = await Promise.all([
    db().query.trattative.findMany({ with: { cliente: true, responsabile: { columns: { nome: true, ruolo: true } } }, orderBy: desc(trattative.id) }),
    db().select({ id: clienti.id, nome: clienti.nome }).from(clienti).orderBy(asc(clienti.nome)),
  ]);
  const attive = elenco.filter((t) => t.fase !== "vinta" && t.fase !== "persa").reduce((s, t) => s + t.valore, 0);

  return (
    <>
      <Testata briciole="Trattative" titolo="Trattative" accanto={<Tag colore="blu">Pipeline attiva: {euro(attive)}</Tag>} sotto="Trascina le schede tra le fasi o cambia dal menu">
        <FinestraModulo titolo="Nuova trattativa" bottone="+ Nuova trattativa" classe="btn pri" azione={creaTrattativa} invia="Crea trattativa">
          <div className="grid g2">
            <Campo etichetta="Cliente">
              <Scelta name="clienteId" voci={anagrafiche.map((c) => ({ valore: c.id, testo: c.nome }))} />
            </Campo>
            <Campo etichetta="Oggetto *">
              <input className="in" name="titolo" required placeholder="Es. 2 Workstation + Monitor" />
            </Campo>
            <Campo etichetta="Valore stimato €">
              <input className="in" type="number" name="valore" min="0" step="0.01" defaultValue="2500" />
            </Campo>
            <Campo etichetta="Prossima azione">
              <input className="in" name="prossimaAzione" defaultValue="Preparare preventivo" />
            </Campo>
            <Campo etichetta="Entro il">
              <input className="in" type="date" name="entro" defaultValue={aggiungiGiorni(oggi(), 3)} />
            </Campo>
          </div>
        </FinestraModulo>
      </Testata>
      <Kanban schede={elenco.map((t) => ({ id: t.id, cliente: t.cliente.nome, titolo: t.titolo, valore: t.valore, fase: t.fase, prossimaAzione: t.prossimaAzione, entro: t.entro, responsabile: t.responsabile, modificabile: puoModificareTrattativa(io.ruolo, io.id, t.responsabileId) }))} />
    </>
  );
}
