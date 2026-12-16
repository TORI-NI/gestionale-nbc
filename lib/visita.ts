import type { Ruolo } from "./dominio";

/** Un passo della visita guidata: cosa dire e, se serve, dove portare. */
export type Passo = { titolo: string; testo: string; href?: string };

const COMUNI_INIZIO: Passo[] = [
  {
    titolo: "Benvenuto nel gestionale",
    testo: "In pochi passi ti mostriamo dove trovi il tuo lavoro. Puoi riaprire questa guida quando vuoi con il pulsante «?» in alto.",
  },
  {
    titolo: "Il menu e i numeri",
    testo: "A sinistra trovi solo le sezioni del tuo ruolo. Il numero accanto a una voce indica quante cose aspettano te.",
  },
];

const COMUNI_FINE: Passo[] = [
  {
    titolo: "Cerca ed esporta",
    testo: "Premi ⌘K (o Ctrl+K) per cercare clienti, preventivi, ordini, DDT, trattative e articoli. Negli elenchi trovi «Esporta» per scaricare i dati in CSV.",
  },
  {
    titolo: "Notifiche e cronologia",
    testo: "La campanella ti avvisa quando qualcuno ti passa il lavoro. Ogni passaggio resta nella cronologia del documento.",
  },
];

const PER_RUOLO: Record<Ruolo, Passo[]> = {
  ceo: [
    { titolo: "Le tue decisioni", testo: "In Validazioni CEO trovi sconti oltre l'8%, modifiche tecniche, proroghe e cambi di dati fiscali da approvare.", href: "/approvazioni" },
    { titolo: "Analisi delle vendite", testo: "In Analisi vendite vedi venduto, margine, conversione e la classifica dei clienti (A, B, C, D), tutto esportabile in CSV.", href: "/analisi" },
  ],
  comm: [
    { titolo: "Clienti e trattative", testo: "Registri il cliente in pochi secondi e segui l'opportunità da contatto a vinta o persa.", href: "/trattative" },
    { titolo: "Preventivi", testo: "Componi il preventivo dal catalogo. Se lo sconto supera l'8% passa al CEO; quando il cliente accetta diventa un ordine.", href: "/preventivi" },
    { titolo: "Come stai vendendo", testo: "In Analisi vendite trovi i tuoi numeri e quali clienti seguire per primi.", href: "/analisi" },
  ],
  mag: [
    { titolo: "Ordini da preparare", testo: "Assegni ogni ordine a un tecnico: al primo passaggio i componenti vengono prelevati dal magazzino.", href: "/ordini" },
    { titolo: "Inventario e DDT", testo: "Carichi, scarichi, richieste di acquisto e DDT di spedizione sono tutti in Inventario & DDT.", href: "/inventario" },
  ],
  tec: [
    { titolo: "I tuoi ordini", testo: "Vedi gli ordini assegnati a te: avanza lo stato, annota seriali e componenti, segnala modifiche al CEO.", href: "/ordini" },
  ],
  amm: [
    { titolo: "Persone e permessi", testo: "In HR decidi le richieste di assenza, gestisci account, buste paga e accessi bloccati.", href: "/hr" },
    { titolo: "Commercialista", testo: "Prepari il pacchetto mensile con assenze approvate e DDT per lo Studio.", href: "/commercialista" },
  ],
};

export const passiVisita = (ruolo: Ruolo): Passo[] => [...COMUNI_INIZIO, ...PER_RUOLO[ruolo], ...COMUNI_FINE];

/** Chiave del browser che ricorda la visita già vista, per persona: chi cambia account la rivede. */
export const chiaveVisita = (personaId: number | string) => `visita-vista:${personaId}`;
