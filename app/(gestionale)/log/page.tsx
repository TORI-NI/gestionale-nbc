import type { Metadata } from "next";
import { testoEliminazione } from "@/components/archivio";
import { type CampoFiltro, Filtri } from "@/components/filtri";
import { TabellaLog } from "@/components/log";
import { SalvataggiFermati } from "@/components/salvataggi-fermati";
import { Paginatore, Schede, Testata } from "@/components/ui";
import { db } from "@/db";
import { staff } from "@/db/schema";
import { NOME_RUOLO, type Ruolo } from "@/lib/dominio";
import { istante } from "@/lib/formato";
import { dataValida, giornoSuccessivo, inizioGiornoRoma } from "@/lib/giorni-roma";
import { ALTRA_ATTIVITA, TIPI_ATTIVITA, tipoAttivita } from "@/lib/log";
import { quanti, testoFiltro } from "@/lib/pagine";
import { decideEliminazioni } from "@/lib/permessi-archivio";
import { richiediPersona } from "@/lib/sessione";
import { elencoLog } from "@/server/elenchi";
import { eliminazioniAperte } from "@/server/eliminazioni";
import { RegistroAccessi } from "./accessi";

export const metadata: Metadata = { title: "Log attività" };
type Parametri = { tab?: string; q?: string; tipo?: string; persona?: string; esito?: string; da?: string; a?: string; pagina?: string };

const SCHEDE: [string, string][] = [
  ["attivita", "Attività"],
  ["archiviate", "Archiviate"],
  ["accessi", "Registro accessi"],
];

const ATTIVITA = ["attività", "attività"] as const;
const TIPI = [...TIPI_ATTIVITA.map((t) => t.tipo).sort(), ALTRA_ATTIVITA.tipo];

export default async function LogAttivita({ searchParams }: { searchParams: Promise<Parametri> }) {
  const io = await richiediPersona("/log");
  const p = await searchParams;
  if (p.tab === "accessi") {
    return (
      <>
        <Testata briciole="Amministrazione & HR" titolo="Registro accessi" sotto="Entrate, uscite, password sbagliate, blocchi e sblocchi degli account" />
        <Schede base="/log" attiva="accessi" voci={SCHEDE} />
        <RegistroAccessi filtri={p} />
      </>
    );
  }
  const archiviate = p.tab === "archiviate";
  const q = testoFiltro(p.q);
  const tipo = TIPI.find((t) => t === p.tipo);
  const da = dataValida(p.da);
  const a = dataValida(p.a);
  const [persone, eliminazioni] = await Promise.all([db().select({ id: staff.id, nome: staff.nome }).from(staff).orderBy(staff.nome), eliminazioniAperte("Log")]);
  const persona = persone.find((x) => String(x.id) === p.persona);
  const elenco = await elencoLog({ archiviate, q, tipo, staffId: persona?.id, dal: da ? inizioGiornoRoma(da) : undefined, prima: a ? inizioGiornoRoma(giornoSuccessivo(a)) : undefined }, p.pagina);

  const scheda = archiviate ? "archiviate" : "attivita";
  const valori = { q, tipo: tipo ?? "", persona: persona ? String(persona.id) : "", da: da ?? "", a: a ?? "" };
  const campi: CampoFiltro[] = [
    { tipo: "cerca", nome: "q", etichetta: "Cerca un'attività o una persona" },
    { tipo: "scelta", nome: "tipo", etichetta: "Tipo", voci: [{ valore: "", testo: "Tutti i tipi" }, ...TIPI.map((t) => ({ valore: t, testo: t }))] },
    { tipo: "scelta", nome: "persona", etichetta: "Dipendente", voci: [{ valore: "", testo: "Tutto il personale" }, ...persone.map((x) => ({ valore: String(x.id), testo: x.nome }))] },
    { tipo: "data", nome: "da", etichetta: "Dal" },
    { tipo: "data", nome: "a", etichetta: "Al" },
  ];

  return (
    <>
      <Testata briciole="Amministrazione & HR" titolo="Log attività" sotto="Registro delle modifiche effettuate nel gestionale" />
      {!archiviate && <SalvataggiFermati io={io} />}
      <Schede base="/log" attiva={scheda} voci={SCHEDE} />
      <Filtri base="/log" fissi={{ tab: scheda }} campi={campi} valori={valori} riassunto={quanti(elenco.totale, ATTIVITA)} />
      <TabellaLog
        archiviate={archiviate}
        decide={decideEliminazioni(io.ruolo)}
        righe={elenco.righe.map((r) => {
          const eliminazione = eliminazioni.get(String(r.id));
          const archiviatore = persone.find((x) => x.id === r.archiviatoDaId)?.nome;
          return {
            id: r.id,
            quando: istante(r.creatoIl),
            nome: r.nome,
            ruolo: NOME_RUOLO[r.ruolo as Ruolo],
            azione: r.azione,
            ...tipoAttivita(r.azione),
            eliminazione: eliminazione && testoEliminazione(eliminazione),
            archiviazione: r.archiviatoIl ? `${r.motivoArchivio || "Motivo non indicato"} · ${istante(r.archiviatoIl)}${archiviatore ? ` · ${archiviatore}` : ""}` : undefined,
          };
        })}
      />
      <Paginatore base="/log" parametri={{ tab: scheda, ...valori }} elenco={elenco} nomi={ATTIVITA} />
      <p className="small mut" style={{ marginTop: 12 }}>Il registro raccoglie le operazioni completate dopo l’attivazione. Le modifiche precedenti non sono ricostruibili.</p>
    </>
  );
}
