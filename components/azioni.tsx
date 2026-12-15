"use client";
import { useRouter } from "next/navigation";
import { type ReactNode, createContext, useContext, useRef, useState, useTransition } from "react";
import type { Azione, Esito } from "@/lib/esito";
import { Icona, type NomeIcona } from "./icona";
import { mostra } from "./toast";

type Dati = Record<string, string | number | boolean>;

export function componi(dati: Dati = {}, modulo?: HTMLFormElement) {
  const fd = new FormData(modulo);
  for (const [k, v] of Object.entries(dati)) fd.set(k, String(v));
  // #62: nelle schede con controllo dei salvataggi contemporanei, quali campi la persona ha cambiato
  if (modulo && "aggiornatoIl" in dati) fd.set("cambiati", campiCambiati(modulo).join(","));
  return fd;
}

/** Nomi dei campi del modulo con un valore diverso da quello mostrato all'apertura. */
const campiCambiati = (modulo: HTMLFormElement) =>
  Array.from(modulo.elements).flatMap((el) => {
    const cambiato =
      el instanceof HTMLSelectElement ? Array.from(el.options).some((o) => o.selected !== o.defaultSelected) : (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && el.value !== el.defaultValue;
    return cambiato && "name" in el && el.name ? [el.name] : [];
  });

/** Esegue un'azione del server, mostra l'esito e apre la pagina indicata, se c'è. */
export function useAzione(azione: Azione) {
  const router = useRouter();
  const [inCorso, avvia] = useTransition();
  const esegui = (dati: FormData, dopo?: (e: Esito) => void) =>
    avvia(async () => {
      let esito: Esito;
      try {
        esito = await azione(dati);
      } catch {
        esito = { ok: false, messaggio: "Connessione interrotta. Controlla la rete e riprova." };
      }
      mostra(esito);
      dopo?.(esito);
      if (esito.ok && esito.vai) router.push(esito.vai);
    });
  return [esegui, inCorso] as const;
}

/** Pulsante che esegue subito un'azione. */
export function Pulsante({ azione, dati, classe = "btn", icona, children }: { azione: Azione; dati?: Dati; classe?: string; icona?: NomeIcona; children: ReactNode }) {
  const [esegui, inCorso] = useAzione(azione);
  return (
    <button type="button" className={classe} disabled={inCorso} onClick={() => esegui(componi(dati))}>
      {icona && <Icona nome={icona} />}
      {children}
    </button>
  );
}

/** Modulo in pagina, con i campi passati come figli. */
export function Modulo({ azione, dati, svuota, className, children }: { azione: Azione; dati?: Dati; svuota?: boolean; className?: string; children: ReactNode }) {
  const [esegui, inCorso] = useAzione(azione);
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const modulo = e.currentTarget;
        esegui(componi(dati, modulo), (esito) => esito.ok && svuota && modulo.reset());
      }}
    >
      <fieldset disabled={inCorso} style={{ display: "contents" }}>
        {children}
      </fieldset>
    </form>
  );
}

type PropsCampo = { azione: Azione; dati?: Dati; nome: string; valore: string | number; etichetta: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "onBlur">;

/** Campo che si salva da solo quando si esce e il valore è cambiato. */
export const CampoAuto = (p: PropsCampo) => (
  // quando il server rimanda un valore diverso, il campo riparte da quello
  <CampoSalvato key={String(p.valore)} {...p} />
);

function CampoSalvato({ azione, dati, nome, valore, etichetta, ...resto }: PropsCampo) {
  const [esegui, inCorso] = useAzione(azione);
  const salvato = useRef(String(valore));
  return (
    <input
      aria-label={etichetta}
      defaultValue={valore}
      aria-busy={inCorso}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      onBlur={(e) => {
        const campo = e.currentTarget;
        const nuovo = campo.value.trim();
        if (nuovo === salvato.current) return;
        esegui(componi({ ...dati, [nome]: nuovo, ...(dati && "aggiornatoIl" in dati ? { cambiati: nome } : {}) }), (esito) => {
          if (esito.ok) salvato.current = nuovo;
          else campo.value = salvato.current;
        });
      }}
      {...resto}
    />
  );
}

/* ---------- Finestre ---------- */

const Chiudi = createContext<() => void>(() => {});
export const useChiudi = () => useContext(Chiudi);

type PropsFinestra = { titolo: string; bottone: ReactNode; classe?: string; icona?: NomeIcona; larga?: boolean; nomeAccessibile?: string; allApertura?: () => void; children: ReactNode };

export function Finestra({ titolo, bottone, classe = "btn", icona, larga, nomeAccessibile, allApertura, children }: PropsFinestra) {
  const ref = useRef<HTMLDialogElement>(null);
  const [aperta, setAperta] = useState(false);
  return (
    <>
      <button
        type="button"
        className={classe}
        aria-label={nomeAccessibile}
        title={nomeAccessibile}
        onClick={() => {
          setAperta(true);
          ref.current?.showModal();
          allApertura?.();
        }}
      >
        {icona && <Icona nome={icona} />}
        {bottone}
      </button>
      <dialog ref={ref} className={larga ? "md wide" : "md"} aria-label={titolo} onClose={() => setAperta(false)} onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
        <div className="mdh">
          <h2 style={{ margin: 0 }}>{titolo}</h2>
          <button type="button" className="x" aria-label="Chiudi" onClick={() => ref.current?.close()}>
            ×
          </button>
        </div>
        {/* montata solo da aperta: ogni apertura riparte pulita */}
        {aperta && <Chiudi value={() => ref.current?.close()}>{children}</Chiudi>}
      </dialog>
    </>
  );
}

function CorpoModulo({ azione, dati, invia, children, aggiornaDopoSuccesso = false }: { azione: Azione; dati?: Dati; invia: string; children: ReactNode; aggiornaDopoSuccesso?: boolean }) {
  const chiudi = useChiudi();
  const router = useRouter();
  const [esegui, inCorso] = useAzione(azione);
  const [esito, setEsito] = useState<Esito | null>(null);

  if (esito?.segreto) {
    return (
      <>
        <div className="mdb">
          <p className="nota">
            <b>{esito.messaggio}.</b> Comunica questa password provvisoria alla persona: compare solo adesso. Potrà cambiarla da «Il mio spazio».
          </p>
          <div className="segreto">{esito.segreto}</div>
        </div>
        <div className="mdf">
          <button type="button" className="btn pri" onClick={chiudi}>
            Fatto
          </button>
        </div>
      </>
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        esegui(componi(dati, e.currentTarget), (r) => {
          if (r.ok && !r.segreto) {
            chiudi();
            if (aggiornaDopoSuccesso) router.refresh();
          } else setEsito(r);
        });
      }}
    >
      <div className="mdb">{children}</div>
      <div className="mdf">
        {esito && !esito.ok && (
          <p className="errore" role="alert" style={{ flex: 1 }}>
            {esito.messaggio}
            {esito.link && (
              <>
                {" "}
                <a href={esito.link.href}>{esito.link.testo}</a>
              </>
            )}
          </p>
        )}
        <button type="button" className="btn" onClick={chiudi}>
          Annulla
        </button>
        <button type="submit" className="btn pri" disabled={inCorso}>
          {invia}
        </button>
      </div>
    </form>
  );
}

/** Finestra con un modulo: resta aperta se il server rifiuta i dati. */
export function FinestraModulo({ azione, dati, invia, children, aggiornaDopoSuccesso, ...finestra }: Omit<PropsFinestra, "allApertura"> & { azione: Azione; dati?: Dati; invia: string; aggiornaDopoSuccesso?: boolean }) {
  return (
    <Finestra {...finestra}>
      <CorpoModulo azione={azione} dati={dati} invia={invia} aggiornaDopoSuccesso={aggiornaDopoSuccesso}>
        {children}
      </CorpoModulo>
    </Finestra>
  );
}
