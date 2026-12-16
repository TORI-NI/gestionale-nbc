"use client";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { indirizzo } from "@/lib/pagine";
import { Link } from "./link";
import { Scelta } from "./ui";

type Voce = { valore: string | number; testo: string };
export type CampoFiltro = { nome: string; etichetta: string } & ({ tipo: "cerca" } | { tipo: "scelta"; voci: readonly (string | Voce)[] } | { tipo: "spunta" } | { tipo: "data" });
type Valori = Record<string, string>;

/** Pausa prima di cercare: non a ogni lettera, e il tempo di finire di scrivere un anno. */
const PAUSA = { cerca: 300, data: 700, scelta: 0, spunta: 0 } as const;

/**
 * Filtri di un elenco: si applicano da soli appena cambiano e restano nell'indirizzo, così si possono ricaricare,
 * condividere e ritrovare tornando indietro. `fissi` sono i parametri della pagina che non sono filtri (la scheda).
 */
export function Filtri({ base, fissi = {}, campi, valori, riassunto }: { base: string; fissi?: Valori; campi: readonly CampoFiltro[]; valori: Valori; riassunto?: ReactNode }) {
  const router = useRouter();
  const [inCorso, avvia] = useTransition();
  const [scritti, setScritti] = useState(valori);
  const arrivato = indirizzo(base, { ...fissi, ...valori });
  const visto = useRef(arrivato);
  const mandati = useRef<string[]>([]);
  const attesa = useRef<{ timer: ReturnType<typeof setTimeout>; vai: () => void }>(null);

  const annulla = () => {
    clearTimeout(attesa.current?.timer);
    attesa.current = null;
  };

  useEffect(() => {
    visto.current = arrivato;
    const i = mandati.current.indexOf(arrivato);
    // è la risposta a un filtro chiesto da qui: intanto la persona può aver scritto altro, che non va toccato
    if (i >= 0) {
      mandati.current = mandati.current.slice(i + 1);
      return;
    }
    // l'indirizzo è cambiato da fuori (scheda, «Indietro», «Rimuovi filtri»): i campi lo seguono
    mandati.current = [];
    annulla();
    setScritti(valori);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `arrivato` contiene già tutti i valori
  }, [arrivato]);
  useEffect(() => annulla, []);

  const applica = (nuovi: Valori, pausa: number) => {
    setScritti(nuovi);
    annulla();
    const vai = () => {
      annulla();
      const url = indirizzo(base, { ...fissi, ...Object.fromEntries(Object.entries(nuovi).map(([k, v]) => [k, v.trim()])) });
      if (url === (mandati.current.at(-1) ?? visto.current)) return;
      mandati.current.push(url);
      avvia(() => router.replace(url, { scroll: false }));
    };
    if (!pausa) return vai();
    attesa.current = { timer: setTimeout(vai, pausa), vai };
  };
  // chi ha finito di scrivere non aspetta
  const subito = () => attesa.current?.vai();

  return (
    <form
      method="get"
      action={base}
      role="search"
      className="filtri"
      aria-busy={inCorso}
      onSubmit={(e) => {
        e.preventDefault();
        subito();
      }}
    >
      {Object.entries(fissi).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      {campi.map((c) => {
        const valore = scritti[c.nome] ?? "";
        const cambia = (v: string) => applica({ ...scritti, [c.nome]: v }, PAUSA[c.tipo]);
        if (c.tipo === "cerca") return <input key={c.nome} className="in cerca" type="search" name={c.nome} maxLength={60} placeholder={c.etichetta} aria-label={c.etichetta} value={valore} onChange={(e) => cambia(e.target.value)} onBlur={subito} />;
        if (c.tipo === "scelta") return <Scelta key={c.nome} name={c.nome} aria-label={c.etichetta} voci={c.voci} value={valore} onChange={(e) => cambia(e.target.value)} />;
        if (c.tipo === "data")
          return (
            <label key={c.nome}>
              {c.etichetta} <input className="in" type="date" name={c.nome} value={valore} onChange={(e) => cambia(e.target.value)} onBlur={subito} />
            </label>
          );
        return (
          <label key={c.nome}>
            <input type="checkbox" name={c.nome} value="1" checked={valore === "1"} onChange={(e) => cambia(e.target.checked ? "1" : "")} /> {c.etichetta}
          </label>
        );
      })}
      {Object.values(valori).some(Boolean) && (
        <Link className="btn sm" href={indirizzo(base, fissi)}>
          Rimuovi filtri
        </Link>
      )}
      <span className="small mut conto" aria-live="polite">
        {riassunto}
      </span>
    </form>
  );
}
