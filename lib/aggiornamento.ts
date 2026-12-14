/** Ogni quanto la pagina aperta si ricarica i dati dal server, per vedere le modifiche dei colleghi. */
export const OGNI_MS = 20_000;

export type StatoPagina = { visibile: boolean; finestraAperta: boolean; staScrivendo: boolean };

/** Si aggiorna solo se non si disturba nessuno: scheda visibile, nessuna finestra aperta, nessun campo in uso. */
export const puoAggiornare = ({ visibile, finestraAperta, staScrivendo }: StatoPagina) => visibile && !finestraAperta && !staScrivendo;
