/** Risposta di ogni azione del server. */
export type Esito = {
  ok: boolean;
  messaggio: string;
  /** pagina da aprire dopo un'azione riuscita */
  vai?: string;
  /** informazione da mostrare una sola volta, per esempio una password provvisoria */
  segreto?: string;
  /** collegamento da mostrare con il messaggio, per esempio al cliente già esistente */
  link?: { href: string; testo: string };
};

export type Azione = (dati: FormData) => Promise<Esito>;
