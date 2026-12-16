import type { clienti, eventi, staff } from "@/db/schema";
import { TIPI_EVENTO } from "@/lib/dominio";
import { giorno, giornoSettimana } from "@/lib/formato";
import { modificaEvento } from "@/server/aziendale";
import { Archivia, Elimina, EliminazioneInAttesa } from "./archivio";
import { Finestra, FinestraModulo } from "./azioni";
import { Campo, Scelta, Tag } from "./ui";

type Evento = typeof eventi.$inferSelect & { persona: Pick<typeof staff.$inferSelect, "nome">; cliente: Pick<typeof clienti.$inferSelect, "nome"> | null };

/** Campi di un evento, uguali per crearlo e per modificarlo. */
export const CampiEvento = ({ valori: v }: { valori: { titolo?: string; tipo?: string; data: string; ora: string } }) => (
  <div className="grid g2">
    <Campo etichetta="Titolo *" largo>
      <input className="in forte" name="titolo" required defaultValue={v.titolo} placeholder="Es. Consegna setup" />
    </Campo>
    <Campo etichetta="Data *">
      <input className="in" type="date" name="data" required defaultValue={v.data} />
    </Campo>
    <Campo etichetta="Ora *">
      <input className="in" type="time" name="ora" required defaultValue={v.ora} />
    </Campo>
    <Campo etichetta="Tipo" largo>
      <Scelta name="tipo" voci={TIPI_EVENTO} defaultValue={v.tipo} />
    </Campo>
  </div>
);

/**
 * Evento nella settimana: nessun pulsante, si clicca e i comandi sono nella finestra. Chi l'ha creato lo modifica;
 * chi può solo archiviarlo (il CEO) lo legge; per gli altri resta un riquadro da consultare.
 */
export function EventoCalendario({ e, proprio, gestisce, decide, inAttesa }: { e: Evento; proprio: boolean; gestisce: boolean; decide: boolean; inAttesa: boolean }) {
  const ora = e.ora.slice(0, 5);
  const chi = `${e.persona.nome}${e.cliente ? ` · ${e.cliente.nome}` : ""}`;
  const riga = (
    <>
      <b>{ora}</b> {e.titolo}
    </>
  );
  const finestra = { titolo: e.titolo, sotto: `${giornoSettimana(e.data)} ${giorno(e.data)} alle ${ora} · ${chi}`, bottone: riga, nomeAccessibile: `Apri l'evento: ${e.titolo}`, classe: "apri" };
  const comune = { tipo: "Evento", id: e.id, nome: `l'evento «${e.titolo}»` } as const;
  const azioni = gestisce && (
    <>
      <Archivia {...comune} />
      {!inAttesa && <Elimina {...comune} decide={decide} />}
    </>
  );
  const avviso = inAttesa && <EliminazioneInAttesa style={{ marginBottom: 16 }} />;
  return (
    <div className={`evento ${proprio || gestisce ? "clic" : ""}`}>
      {proprio ? (
        <FinestraModulo {...finestra} azione={modificaEvento} dati={{ id: e.id }} invia="Salva modifiche" azioni={azioni} aggiornaDopoSuccesso>
          {avviso}
          <CampiEvento valori={{ titolo: e.titolo, tipo: e.tipo, data: e.data, ora }} />
        </FinestraModulo>
      ) : gestisce ? (
        <Finestra {...finestra}>
          <div className="mdb">
            {avviso}
            <Tag>{e.tipo}</Tag>
            <p className="small mut" style={{ margin: "10px 0 0" }}>
              Solo {e.persona.nome}, che l&apos;ha creato, può modificarlo.
            </p>
          </div>
          <div className="mdf">
            <div className="altre">{azioni}</div>
          </div>
        </Finestra>
      ) : (
        <div className="small">{riga}</div>
      )}
      <div className="small mut">{chi}</div>
      {inAttesa && <EliminazioneInAttesa style={{ marginTop: 6 }} />}
    </div>
  );
}
