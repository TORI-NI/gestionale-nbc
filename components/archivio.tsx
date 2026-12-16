import type { CSSProperties, ReactNode } from "react";
import { GIORNI_RIPENSAMENTO, type StatoEliminazione, type TipoScheda } from "@/lib/dominio";
import { giorno, isoData, istante } from "@/lib/formato";
import { annullaEliminazione, archiviaScheda, eliminaScheda, ripristinaScheda } from "@/server/archivio";
import { FinestraModulo, Pulsante } from "./azioni";
import { CampiMotivo } from "./motivo-archivio";
import { Campo, Tag } from "./ui";

type Props = { tipo: TipoScheda; id: string | number; nome: string; classe?: string };
type Eliminazione = {
  id: number;
  stato: StatoEliminazione;
  eseguiIl: Date | null;
  motivo: string;
  creatoIl: Date;
  richiedenteId: number;
  richiedente: { nome: string };
  decisoDaId: number | null;
  decisoDa: { nome: string } | null;
  decisoIl: Date | null;
};

/** Cosa cambia per chi lavora, oltre a sparire dagli elenchi. */
const EFFETTO: Partial<Record<TipoScheda, string>> = {
  Cliente: "Non si può scegliere per nuove trattative o preventivi, e non deve avere trattative, ordini o preventivi aperti.",
  Trattativa: "Non conta più nella pipeline attiva.",
  Preventivo: "Non si può modificare né inviare e i promemoria di scadenza si fermano.",
  Ordine: "Esce dall'elenco degli ordini; DDT, scheda cliente e pacchetto per il commercialista restano invariati.",
  Articolo: "Non si può aggiungere ai nuovi preventivi; ordini, preventivi e movimenti già registrati restano visibili.",
};

export const Archivia = ({ tipo, id, nome, classe = "btn" }: Props) => (
  <FinestraModulo titolo={`Archiviare ${nome}?`} bottone="Archivia" nomeAccessibile={`Archivia ${nome}`} classe={classe} azione={archiviaScheda} dati={{ tipo, id }} invia="Archivia" aggiornaDopoSuccesso>
    <p className="nota">Sparisce dagli elenchi di lavoro ma non si perde: si ritrova in archivio e si può ripristinare in qualsiasi momento.</p>
    {EFFETTO[tipo] && <p className="small mut nota">{EFFETTO[tipo]}</p>}
    <CampiMotivo tipo={tipo} />
  </FinestraModulo>
);

export const Ripristina = ({ tipo, id, nome, classe = "btn" }: Props) => (
  <Pulsante azione={ripristinaScheda} dati={{ tipo, id }} classe={classe}>
    <span aria-label={`Ripristina ${nome}`}>Ripristina</span>
  </Pulsante>
);

/** Eliminazione: per il CEO parte subito l'attesa, per gli altri è una richiesta che il CEO deve approvare. */
export const Elimina = ({ tipo, id, nome, classe = "btn", decide }: Props & { decide: boolean }) => (
  <FinestraModulo
    titolo={decide ? `Eliminare ${nome}?` : `Chiedi di eliminare ${nome}`}
    bottone="Elimina"
    nomeAccessibile={decide ? `Elimina ${nome}` : `Chiedi al CEO di eliminare ${nome}`}
    classe={`${classe} dang`}
    azione={eliminaScheda}
    dati={{ tipo, id }}
    invia={decide ? `Elimina tra ${GIORNI_RIPENSAMENTO} giorni` : "Invia al CEO"}
    aggiornaDopoSuccesso
  >
    <p className="nota">
      {decide
        ? `Va subito in archivio e tra ${GIORNI_RIPENSAMENTO} giorni si elimina da sola, per sempre. Fino ad allora puoi annullare da Validazioni.`
        : `La richiesta arriva al CEO in Validazioni: finché non approva non cambia niente. Se approva, va in archivio e dopo ${GIORNI_RIPENSAMENTO} giorni si elimina da sola, per sempre.`}
    </p>
    <Campo etichetta="Motivo *">
      <textarea className="in" name="motivo" required maxLength={500} rows={3} />
    </Campo>
  </FinestraModulo>
);

export const AnnullaEliminazione = ({ id, nome, classe = "btn sm" }: { id: number; nome: string; classe?: string }) => (
  <Pulsante azione={annullaEliminazione} dati={{ id }} classe={classe}>
    <span aria-label={`Annulla l'eliminazione: ${nome}`}>Annulla eliminazione</span>
  </Pulsante>
);

/** Comandi di una scheda nell'elenco degli archiviati: con un'eliminazione programmata si può solo annullarla. */
export const AzioniArchivio = ({ decide, eliminazione: e, ...scheda }: Props & { decide: boolean; eliminazione?: Eliminazione }) =>
  e?.stato === "Programmata" ? (
    decide && <AnnullaEliminazione id={e.id} nome={scheda.nome} />
  ) : (
    <>
      <Ripristina {...scheda} classe="btn sm" /> {!e && <Elimina {...scheda} classe="btn sm" decide={decide} />}
    </>
  );

/** Perché, quando e da chi è stata archiviata una scheda. */
export const NotaArchivio = ({ motivo, il, da }: { motivo: string; il: Date | null; da?: string }) => (
  <>
    {motivo || <span className="mut">Motivo non indicato</span>}
    {il && (
      <div className="small mut">
        {istante(il)}
        {da && ` · ${da}`}
      </div>
    )}
  </>
);

/** Riquadro in testa a una scheda archiviata, con il pulsante per ripristinarla passato come figlio. */
export const AvvisoArchivio = ({ testo, motivo, il, da, children }: { testo: string; motivo: string; il: Date | null; da?: string; children?: ReactNode }) => (
  <div className="alert a-blu" role="status" style={{ justifyContent: "space-between" }}>
    <span>
      <b>{testo}</b>
      {il && ` il ${istante(il)}`}
      {da && ` da ${da}`}. {motivo && `Motivo: ${motivo}. `}Non compare negli elenchi di lavoro.
    </span>
    {children}
  </div>
);

export const testoEliminazione = (e: Pick<Eliminazione, "stato" | "eseguiIl">) => (e.stato === "Programmata" ? `Si elimina il ${giorno(isoData(e.eseguiIl!))}` : "Eliminazione in attesa del CEO");

/** Chi ha voluto un'eliminazione programmata e quando il CEO l'ha decisa. */
export const testoDecisione = (e: Eliminazione) =>
  `${e.richiedenteId === e.decisoDaId ? "decisa da" : `chiesta da ${e.richiedente.nome} e approvata da`} ${e.decisoDa?.nome} il ${istante(e.decisoIl!)}`;

export const TagEliminazione = ({ eliminazione: e }: { eliminazione?: Eliminazione }) => e && <Tag colore="red">{testoEliminazione(e)}</Tag>;

/** Segno compatto per le schede strette (trattative, calendario), dove un'etichetta uscirebbe dal bordo. */
export const EliminazioneInAttesa = ({ style }: { style?: CSSProperties }) => (
  <div className="alert a-red" style={{ padding: "5px 8px", margin: 0, fontSize: 11.5, ...style }}>
    Eliminazione in attesa del CEO
  </div>
);

/** Riquadro in testa a una scheda da eliminare; con un'eliminazione programmata sta al posto di AvvisoArchivio, e chi decide può annullarla. */
export const AvvisoEliminazione = ({ eliminazione: e, nome, decide }: { eliminazione?: Eliminazione; nome: string; decide: boolean }) =>
  e && (
    <div className="alert a-red" role="status" style={{ justifyContent: "space-between" }}>
      <span>
        {e.stato === "Programmata" ? (
          <>
            <b>{testoEliminazione(e)}</b>, intanto è in archivio. Eliminazione {testoDecisione(e)}.
          </>
        ) : (
          <>
            <b>Eliminazione chiesta al CEO</b> da {e.richiedente.nome} il {istante(e.creatoIl)}.
          </>
        )}{" "}
        Motivo: {e.motivo}
      </span>
      {decide && e.stato === "Programmata" && <AnnullaEliminazione id={e.id} nome={nome} />}
    </div>
  );
