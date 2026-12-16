import { and, asc, desc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import type { Metadata } from "next";
import { AzioniArchivio, NotaArchivio, TagEliminazione } from "@/components/archivio";
import { FinestraModulo } from "@/components/azioni";
import { CampiTrattativa, Kanban } from "@/components/trattative";
import { Schede, Tabella, Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { clienti, modelliPreventivo, preventivi, staff, trattative } from "@/db/schema";
import { FASI, totali, trattativaConclusa } from "@/lib/dominio";
import { aggiungiGiorni, euro, oggi } from "@/lib/formato";
import { decideEliminazioni, puoArchiviare } from "@/lib/permessi-archivio";
import { richiediPersona } from "@/lib/sessione";
import { puoModificareTrattativa } from "@/lib/permessi-trattative";
import { creaTrattativa } from "@/server/commerciale";
import { eliminazioniAperte } from "@/server/eliminazioni";

export const metadata: Metadata = { title: "Trattative" };

export default async function Trattative({ searchParams }: { searchParams: Promise<{ tab?: string; scheda?: string }> }) {
  const io = await richiediPersona("/trattative");
  const { tab, scheda } = await searchParams;
  const inArchivio = tab === "archiviate";
  const [elenco, anagrafiche, responsabili, eliminazioni, proposte, modelli] = await Promise.all([
    db().query.trattative.findMany({ with: { cliente: true, responsabile: { columns: { nome: true, ruolo: true } }, archiviatoDa: { columns: { nome: true } } }, orderBy: desc(trattative.id) }),
    // #64: i clienti disattivati o archiviati non ricevono nuove trattative
    db().select({ id: clienti.id, nome: clienti.nome }).from(clienti).where(and(isNull(clienti.disattivatoIl), isNull(clienti.archiviatoIl))).orderBy(asc(clienti.nome)),
    io.ruolo === "ceo" ? db().select({ id: staff.id, nome: staff.nome }).from(staff).where(and(eq(staff.attivo, true), inArray(staff.ruolo, ["ceo", "comm"]))).orderBy(asc(staff.nome)) : Promise.resolve([]),
    eliminazioniAperte("Trattativa"),
    // un preventivo in archivio resta visibile solo dove è già collegato
    db().query.preventivi.findMany({
      where: or(isNotNull(preventivi.trattativaId), isNull(preventivi.archiviatoIl)),
      columns: { id: true, codice: true, titolo: true, stato: true, clienteId: true, trattativaId: true, archiviatoIl: true },
      with: { righe: { columns: { prezzo: true, costo: true, qty: true, sconto: true } } },
      orderBy: desc(preventivi.id),
    }),
    db().select({ id: modelliPreventivo.id, nome: modelliPreventivo.nome }).from(modelliPreventivo).orderBy(asc(modelliPreventivo.nome)),
  ]);
  const collegabili = proposte.map(({ righe, archiviatoIl, ...p }) => ({ ...p, netto: totali(righe).netto, archiviato: !!archiviatoIl }));
  const visibili = elenco.filter((t) => !t.archiviatoIl);
  const archiviate = elenco.filter((t) => t.archiviatoIl);
  const attive = visibili.filter((t) => !trattativaConclusa(t.fase)).reduce((s, t) => s + t.valore, 0);
  const decide = decideEliminazioni(io.ruolo);

  return (
    <>
      <Testata briciole="Trattative" titolo="Trattative" accanto={<Tag colore="blu">Pipeline attiva: {euro(attive)}</Tag>} sotto={inArchivio ? "Fuori dalla pipeline finché non si ripristinano" : "Trascina una scheda per cambiare fase, cliccala per modificarla"}>
        <FinestraModulo titolo="Nuova trattativa" sotto="Parte da «Primo contatto» e ne sei responsabile" bottone="+ Nuova trattativa" classe="btn pri" azione={creaTrattativa} invia="Crea trattativa" aggiornaDopoSuccesso>
          <CampiTrattativa clienti={anagrafiche} preventivi={collegabili} valori={{ valore: 2500, prossimaAzione: "Preparare preventivo", entro: aggiungiGiorni(oggi(), 3) }} />
        </FinestraModulo>
      </Testata>
      <Schede
        base="/trattative"
        attiva={inArchivio ? "archiviate" : "elenco"}
        voci={[
          ["elenco", "Trattative"],
          ["archiviate", `Archiviate (${archiviate.length})`],
        ]}
      />
      {inArchivio ? (
        <Tabella colonne={["Trattativa", "Cliente", "Responsabile", "Fase", { testo: "Valore", n: true }, "Motivo dell'archiviazione", ""]}>
          {archiviate.length === 0 && (
            <tr>
              <td colSpan={7} className="empty">
                Nessuna trattativa in archivio.
              </td>
            </tr>
          )}
          {archiviate.map((t) => {
            const eliminazione = eliminazioni.get(String(t.id));
            return (
              <tr key={t.id}>
                <td>
                  <b>{t.titolo}</b> <TagEliminazione eliminazione={eliminazione} />
                </td>
                <td>{t.cliente.nome}</td>
                <td className="small">{t.responsabile.nome}</td>
                <td className="small">{FASI.find((f) => f.id === t.fase)?.nome ?? t.fase}</td>
                <td className="n">{euro(t.valore)}</td>
                <td>
                  <NotaArchivio motivo={t.motivoArchivio} il={t.archiviatoIl} da={t.archiviatoDa?.nome} />
                </td>
                <td className="n">
                  {puoArchiviare("Trattativa", io.ruolo, io.id, t.responsabileId) && <AzioniArchivio tipo="Trattativa" id={t.id} nome={`la trattativa «${t.titolo}»`} decide={decide} eliminazione={eliminazione} />}
                </td>
              </tr>
            );
          })}
        </Tabella>
      ) : (
        <Kanban
          responsabili={responsabili}
          clienti={anagrafiche}
          preventivi={collegabili}
          modelli={modelli}
          daAprire={Number(scheda) || undefined}
          puoAssegnare={io.ruolo === "ceo"}
          decide={decide}
          schede={visibili.map((t) => ({
            id: t.id,
            clienteId: t.clienteId,
            cliente: t.cliente.nome,
            titolo: t.titolo,
            valore: t.valore,
            fase: t.fase,
            prossimaAzione: t.prossimaAzione,
            entro: t.entro,
            responsabile: t.responsabile,
            responsabileId: t.responsabileId,
            aggiornatoIl: t.aggiornatoIl.toISOString(),
            modificabile: puoModificareTrattativa(io.ruolo, io.id, t.responsabileId),
            inAttesa: eliminazioni.has(String(t.id)),
          }))}
        />
      )}
    </>
  );
}
