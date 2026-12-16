# GestionaleToriniDemo

GestionaleToriniDemo è un gestionale web dimostrativo per una piccola azienda che vende e assembla computer. Riunisce in un solo flusso clienti, trattative, preventivi, approvazioni, ordini, magazzino, spedizioni e attività del personale.

La demo rende visibile come questi ruoli possano collaborare senza passare continuamente tra fogli di calcolo e conversazioni separate: ogni fase aggiorna lo stato condiviso, conserva una cronologia e avvisa chi deve agire dopo. L’azienda, le persone e i dati di esempio sono inventati; il dominio `.example` è usato intenzionalmente nei record demo.

Demo online: <https://gestionaletorinidemo.deadmedia.store>

Demo statica originale: [`demo/index.html`](demo/index.html)

## Perché esiste

Il caso d’uso è una vendita che diventa lavoro operativo. Un Commerciale registra un cliente e segue l’opportunità; prepara un preventivo usando il catalogo e i prezzi; il CEO interviene quando lo sconto supera la soglia; dopo l’accettazione il Magazziniere prepara e assegna l’ordine; il Tecnico assembla e collauda; infine il Magazziniere emette il DDT e registra il corriere. HR e Amministrazione gestiscono nel frattempo assenze, comunicazioni, account e documenti di supporto.

Il prodotto serve a mantenere un’unica vista di quel percorso e a chiarire responsabilità e passaggi. Le approvazioni e le transizioni di stato sono nel gestionale, invece che affidate alla memoria dei singoli. La cronologia mostra cosa è successo; le notifiche indicano chi deve intervenire; il magazzino impedisce di impegnare pezzi che non sono disponibili.

È una demo e non un ERP completo: alcune azioni rappresentano o registrano operazioni che avvengono fuori dall’app. Le limitazioni sono elencate in [Cosa è simulato](#cosa-è-simulato).

## Come funziona il flusso

1. **Clienti e trattative.** Il Commerciale registra il cliente in pochi secondi (nome, telefono, email e canale di provenienza) e segue l’opportunità attraverso contatto, valutazione, preventivo, vinta o persa. Finché mancano i dati obbligatori il cliente è «Da completare» e l’Amministrazione li completa partendo dall’elenco dei clienti da completare. Lo stato del cliente dice quanto è un buon cliente, con colore e percentuale: Ottimo, Buono, Occasionale, Da convincere, Cattivo o Nuovo, in base a quanto compra, quanti preventivi accetta e quanto ci mette a decidere (#109). Quando il rapporto finisce lo si archivia; archivio ed eliminazione dei clienti spettano al CEO. Note e attività compaiono nella cronologia del cliente. Una trattativa si sposta di fase trascinandola; cliccandola si apre una finestra per modificarne cliente, oggetto, valore, prossima azione, scadenza, fase e preventivi collegati, e da lì si crea un preventivo, si cambia responsabile, si archivia o si elimina. Un preventivo si collega a una trattativa dello stesso cliente, quando nasce o dopo, dalla finestra della trattativa: quando viene inviato la trattativa passa a «Preventivo inviato», quando il cliente lo accetta a «Vinta».
2. **Preventivi e approvazioni.** Il Commerciale compone il preventivo dal catalogo, aggiunge voci personalizzate per ciò che in catalogo non c’è, aggiorna quantità e sconti e ne controlla totali, IVA e margine. Prezzo, costo e descrizione vengono copiati nelle righe del preventivo: un successivo aggiornamento del listino non cambia le proposte già create. Uno sconto massimo superiore all’8% richiede approvazione CEO. Il preventivo approvato è stampabile in PDF; l’invio al cliente è manuale e poi si registra nell’app.
3. **Accettazione e ordine.** Quando il cliente accetta, il Commerciale registra l’accettazione. In una transazione viene creato un solo ordine collegato al preventivo e ne vengono copiate le righe. Il Magazziniere riceve una notifica.
4. **Preparazione e officina.** Il Magazziniere assegna l’ordine a un Tecnico. Al primo passaggio fuori da “Da preparare” i componenti vengono prelevati una sola volta: se le quantità non bastano, l’intera operazione viene annullata e vengono avvisati Commerciale e CEO. Il Tecnico assegnato aggiorna stato, componenti, seriali e note. Una modifica tecnica passa al CEO per la decisione.
5. **DDT e spedizione.** Il Magazziniere genera il DDT stampabile, registra corriere e tracking oppure il ritiro in sede. La testata del DDT conserva i dati del destinatario al momento dell’emissione. I corrieri sono valori descrittivi: il gestionale non prenota ritiri né interroga i sistemi dei corrieri.
6. **Magazzino e acquisti.** I movimenti di carico e scarico sono registrati con quantità, causale, data e persona. La scheda «Magazzini» riassume ogni magazzino in un riquadro (articoli, pezzi, valore, mancanze) e cliccandolo si apre la pagina con tutto il suo inventario. «Aggiorna giacenza» apre una finestra per aggiungere o togliere pezzi, con un motivo facoltativo. La giacenza non può diventare negativa. Sotto soglia, Commerciale e CEO ricevono una notifica; il Magazziniere (o CEO) può avviare una richiesta di acquisto, che segue gli stati in attesa, approvata, ordinata, arrivata o rifiutata. Il carico dell’arrivo incrementa la giacenza. Inventario fisico e scansione di EAN supportano il controllo e la ricerca degli articoli; un lettore USB compatibile con input da tastiera può inserire il codice direttamente nel campo.
7. **Attività aziendali.** Il Calendario è condiviso e un evento si apre cliccandolo, con modifica, archivio ed eliminazione nella sua finestra; le richieste di assenza arrivano ad Amministrazione; comunicazioni e documenti sono consultabili nello spazio personale. Amministrazione e CEO possono scaricare un pacchetto mensile CSV o JSON con assenze approvate e DDT per lo Studio. Il registro attività permette a CEO e Amministrazione di filtrare le operazioni registrate per persona, tipo e periodo; ogni tipo di attività ha il suo colore.

## Ruoli e collaborazione

Le sezioni sono filtrate per ruolo e ogni azione che modifica dati verifica di nuovo l’utente e il ruolo sul server. Il menu dell’interfaccia non è considerato un confine di sicurezza. Un Tecnico vede in dettaglio gli ordini assegnati a lui; ogni operazione sull’ordine ricontrolla l’assegnazione.

| Ruolo | Accesso e responsabilità | Passaggi con gli altri |
| --- | --- | --- |
| **CEO** | Accesso trasversale. Approva preventivi con sconto oltre l’8%, decide richieste di modifica tecnica, di acquisto e di eliminazione; può operare nei flussi di magazzino e HR. | Riceve richieste che superano le soglie o necessitano una decisione; restituisce l’esito al responsabile tramite notifica e cronologia. |
| **Commerciale** | Clienti, trattative e preventivi; consulta gli ordini. Registra accettazione del cliente e segue la trattativa fino alla conversione in ordine. | Invia al CEO gli sconti fuori soglia; riceve avvisi su ordini bloccati per indisponibilità e articoli sotto scorta. |
| **Magazziniere** | Inventario, richieste di acquisto, assegnazione degli ordini, prelievi, DDT e spedizioni. | Assegna il lavoro al Tecnico e riceve l’avviso quando il collaudo è concluso; acquisti richiedono approvazione CEO o Amministrazione. |
| **Tecnico** | Lavora sugli ordini assegnati: avanza gli stati, annota dettagli tecnici e seriali e segnala modifiche. Può consultare preventivi e inventario, senza gestire clienti o giacenze. | Segnala al CEO le modifiche richieste; il Magazziniere riceve la conclusione e prepara la spedizione. |
| **Amministrazione** | HR, permessi, account del personale, area commercialista, approvazione degli acquisti, registro accessi e salvataggi fermati. Completa i dati dei clienti «Da completare». | Decide le richieste di assenza e acquisto, pubblica comunicazioni e prepara il pacchetto per lo Studio. |

Tutti i ruoli hanno Calendario e “Il mio spazio”. I permessi esatti per sezione e le regole del flusso acquisti sono definiti in [`lib/dominio.ts`](lib/dominio.ts); controlli e azioni server sono in `server/`.

### Regole operative e motivazioni

- **Controlli sul server a ogni richiesta.** Il ruolo e lo stato attivo vengono letti dalla tabella `staff` quando si autentica una richiesta. In questo modo la disattivazione di una persona ha effetto immediato e una chiamata diretta a un’azione non può basarsi soltanto sul menu mostrato nel browser.
- **Account separati dai ruoli aziendali.** Neon Auth conserva identità e sessioni; `staff` contiene ruolo e dati HR. Nessun dipendente è amministratore Neon: un account di servizio gestisce creazione, blocco e reset degli account dopo i controlli dell’app. Questo evita di delegare a un utente un accesso che aggirerebbe le autorizzazioni applicative.
- **Scritture atomiche.** Le azioni applicative validano gli input con Zod e svolgono aggiornamenti collegati in transazioni PostgreSQL. Se un controllo fallisce, per esempio manca stock, ordine, movimenti e notifiche della transazione non vengono salvati a metà.
- **Stati e numeri coerenti.** Stati e categorie condivisi sono enum PostgreSQL. I codici progressivi usano `contatori` dentro la transazione: un’operazione annullata non consuma il numero. Vincoli univoci impediscono, tra l’altro, di convertire due volte lo stesso preventivo in ordine.
- **Storico e notifiche interne.** Passaggi significativi sono annotati in `storico`; le notifiche in-app indicano destinatario e collegamento all’azione. Gli avvisi di sotto scorta sono inviati al momento in cui la giacenza attraversa la soglia, evitando un messaggio per ogni movimento successivo.
- **Accesso protetto (#63).** Dopo 5 password sbagliate l’account si ferma per 5 minuti («Troppi tentativi. Riprova tra 5 minuti.»); un nuovo errore entro 15 minuti dalla fine del blocco lo blocca in modo permanente, anche su Neon Auth. Dalla pagina di accesso la persona preme «Richiedi sblocco»: CEO e Amministrazione ricevono una notifica (e un’email, se il servizio è configurato) e in HR → «Accessi bloccati» il pulsante «Sblocca» si attiva solo dopo quella richiesta. I tentativi si contano per email, anche per indirizzi inesistenti, così le risposte non rivelano quali account esistono. Dopo 20 minuti senza clic o tasti la sessione si chiude, con avviso al 19° minuto; il server lo controlla anche a pagina chiusa tramite un cookie firmato. Ogni accesso, uscita, errore, blocco, richiesta e sblocco finisce nel «Registro accessi» in Log attività.
- **Permessi su preventivi e clienti (#61).** Un preventivo lo modificano, confermano, inviano e accettano solo il suo responsabile e il CEO; gli altri commerciali lo consultano. La scadenza la cambiano le stesse persone: fino a 30 giorni dalla data del preventivo basta il responsabile, oltre (o se il preventivo è già scaduto) la nuova data va approvata dal CEO in Approvazioni; un preventivo scaduto non si accetta. Ogni cliente ha un commerciale di riferimento, che il CEO può cambiare: lui, l’Amministrazione e il CEO modificano anagrafica e recapiti; i dati fiscali, dopo la creazione, solo Amministrazione e CEO, con avviso al commerciale e valore prima e dopo nello storico. Cambiare partita IVA o codice fiscale di un cliente con ordini richiede il CEO. Tutti i controlli sono sul server.
- **Archiviare ed eliminare.** Clienti, trattative, eventi, preventivi e articoli si archiviano senza approvazione: spariscono dagli elenchi di lavoro, restano nella scheda «Archiviati» e si ripristinano. Chi archivia sceglie un motivo da un elenco (con «Altro» lo spiega a parole): il CEO lo legge negli archivi e nella scheda. Lo fa chi cura la scheda: commerciale di riferimento o Amministrazione per i clienti, responsabile per trattative e preventivi, chi l’ha creato per gli eventi, Magazziniere per gli articoli; il CEO sempre. Le stesse persone possono chiedere l’eliminazione definitiva, con un motivo: decide il CEO in Validazioni, e per rifiutare scrive un commento. Dopo il suo sì la scheda va in archivio e si elimina da sola dopo 30 giorni: fino ad allora il CEO può annullare da Validazioni. Se a chiederla è il CEO, l’attesa parte subito. L’eliminazione scatta quando qualcuno usa il gestionale, senza un programma pianificato. Non si elimina ciò che ha documenti collegati (cliente con trattative, preventivi o ordini; preventivo con un ordine; articolo con giacenza, documenti o movimenti di merce): si può solo archiviare. Il registro accessi non si archivia né si elimina. La regola è in [`lib/permessi-archivio.ts`](lib/permessi-archivio.ts).
- **Niente log attività (#96).** Il gestionale non scrive più un registro di tutte le operazioni: la cronologia di clienti, preventivi e ordini e il registro delle eliminazioni dicono chi ha fatto cosa. Registro accessi e salvataggi fermati sono in HR, per CEO e Amministrazione. La tabella `log_attivita` resta nel database con le righe già scritte, finché il CEO non decide se esportarla o cancellarla.
- **Trattativa e preventivi vanno d’accordo.** Una trattativa può avere più preventivi, dello stesso cliente; un preventivo appartiene al massimo a una trattativa. L’invio di un preventivo porta la trattativa a «Preventivo inviato», l’accettazione a «Vinta». Anche quando la fase si cambia a mano, trascinando la scheda o dalla sua finestra, il server controlla i preventivi collegati: «Preventivo inviato» ne richiede almeno uno inviato, «Vinta» almeno uno accettato; con un preventivo già accettato si può passare solo a «Vinta». Quelli in archivio non contano, se non sono accettati. Senza preventivi una trattativa si può comunque vincere o perdere. Le regole sono `faseDopoPreventivo` e `bloccoFase` in [`lib/dominio.ts`](lib/dominio.ts).
- **Voci personalizzate.** Una riga di preventivo senza articolo ha descrizione, prezzo e costo scritti a mano e dice se è un prodotto o un servizio. Passa all’ordine, alle copie e ai modelli come le altre, ma il magazzino non la conta e non la scarica: nell’ordine un prodotto compare «Fuori catalogo», da procurare a parte, e finisce sul DDT; un servizio no.
- **Elenchi a pagine.** Inventario, movimenti, clienti, preventivi, ordini e registro accessi leggono dal database 25 righe alla volta. Ricerca e filtri si applicano mentre si scrive o si sceglie, valgono su tutto l’elenco e restano nell’indirizzo della pagina: si possono condividere e ritrovare con «Indietro». Il codice comune è in [`lib/pagine.ts`](lib/pagine.ts) e [`server/elenchi.ts`](server/elenchi.ts).
- **Cliente in lettura.** La scheda del cliente mostra i dati; si cambiano dalle finestre «Modifica», visibili solo a chi può farlo.
- **Snapshot dei documenti commerciali.** Le righe di preventivo e l’intestazione del DDT conservano i dati usati quando sono stati creati. Così un cambio di listino o di anagrafica non riscrive retroattivamente un documento già preparato.

## Integrazioni e architettura

- **Neon PostgreSQL** ospita il database dell’app. Il branch `dev` è usato per lo sviluppo e `main` per l’ambiente online.
- **Neon Auth** gestisce accesso email/password, sessioni e operazioni sugli account tramite account di servizio. Il ruolo e l’abilitazione effettivi vengono dal database applicativo, non dal ruolo tecnico di Neon.
- **Cloudflare Workers** ospita l’app pubblicata. **Hyperdrive** gestisce il pool di connessioni verso Neon nel Worker; in locale l’app si connette direttamente usando `DATABASE_URL`.
- **Limiti di Cloudflare.** Il piano gratuito concede 10 ms di CPU a richiesta, tollerando picchi occasionali, e 100.000 richieste al giorno: una pagina del gestionale ne usa di più, quindi le richieste inutili contano. Per questo i link usano [`components/link.tsx`](components/link.tsx), che non carica le pagine in anticipo. Una richiesta interrotta per limite di CPU può lasciare sporche le variabili globali del Worker: ciò che vale per una sola richiesta, come la persona e la connessione, si conserva con `cacheForRequest` di vinext e mai con `cache` di React.
- **Vinext, Vite e React** eseguono l’applicazione con API e convenzioni Next.js. **Drizzle ORM** descrive lo schema e accede a PostgreSQL; **Drizzle Kit** genera e applica le migrazioni.
- **Zod** valida i dati in ingresso alle azioni server; **Vitest** e **PGlite** sono usati dai test presenti nel repository.
- **Email**: solo la richiesta di sblocco account usa l’email, tramite Resend, e solo se sono impostati `RESEND_API_KEY` ed `EMAIL_MITTENTE` (in locale in `.env.local`, online come segreti del Worker). Senza, la richiesta arriva solo come notifica nel gestionale.
- **Nessun provider OCR, corriere, paghe o archiviazione documentale esterno** è collegato attualmente. PDF e pacchetti per lo Studio sono generati dall’app; l’invio o la conservazione dei file può richiedere operazioni esterne.
- Il lettore barcode usa il comportamento da tastiera di un lettore USB e i codici EAN-8/EAN-13 salvati nel catalogo; non c’è un SDK o servizio di scansione esterno.

## Database: tabelle e relazioni

Lo schema applicativo è in [`db/schema.ts`](db/schema.ts); le migrazioni SQL sono in [`db/migrazioni/`](db/migrazioni/). Neon Auth ha inoltre il proprio schema gestito dal servizio: non è modificato dalle migrazioni dell’app.

```mermaid
erDiagram
  STAFF ||--o{ TRATTATIVE : segue
  CLIENTI ||--o{ TRATTATIVE : ha
  CLIENTI ||--o{ PREVENTIVI : riceve
  STAFF ||--o{ PREVENTIVI : prepara
  TRATTATIVE o|--o{ PREVENTIVI : riguarda
  PREVENTIVI ||--o{ PREVENTIVO_RIGHE : contiene
  ARTICOLI o|--o{ PREVENTIVO_RIGHE : quotato
  PREVENTIVI o|--o| ORDINI : converte
  CLIENTI ||--o{ ORDINI : acquista
  STAFF o|--o{ ORDINI : assegnato
  ORDINI ||--o{ ORDINE_RIGHE : contiene
  ARTICOLI o|--o{ ORDINE_RIGHE : prelevato
  ORDINI o|--o| DDT : documenta
  DDT ||--o{ DDT_RIGHE : contiene
  ARTICOLI ||--o{ MOVIMENTI_MAGAZZINO : registra
  STAFF ||--o{ MOVIMENTI_MAGAZZINO : esegue
  ARTICOLI ||--o{ RICHIESTE_ACQUISTO : richiesto
  STAFF ||--o{ RICHIESTE_ACQUISTO : richiede_o_decide
  ORDINI ||--o{ RICHIESTE_MODIFICA : modifica
  STAFF ||--o{ RICHIESTE_MODIFICA : richiede
  STAFF ||--o{ EVENTI : calendario
  CLIENTI o|--o{ EVENTI : associato
  STAFF ||--o{ PERMESSI : richiede
  STAFF ||--o{ BUSTE_PAGA : riceve
  STAFF ||--o{ COMUNICAZIONI : scrive
  COMUNICAZIONI ||--o{ COMUNICAZIONI_LETTURE : letture
  STAFF ||--o{ COMUNICAZIONI_LETTURE : legge
  STAFF ||--o{ NOTIFICHE : riceve
  STAFF ||--o{ LOG_ATTIVITA : esegue
  STAFF ||--o{ RICHIESTE_ELIMINAZIONE : richiede_o_decide
```

| Area | Tabelle | Relazioni principali |
| --- | --- | --- |
| Persone e accesso | `staff`, `blocchi_accesso`, `registro_accessi` | Associa una persona aziendale all’ID utente Neon Auth; è il riferimento per responsabili, tecnici, richiedenti e destinatari. `blocchi_accesso` conta tentativi e blocchi per email; `registro_accessi` registra entrate, uscite, errori, blocchi e sblocchi. |
| Vendite | `clienti`, `trattative`, `preventivi`, `preventivo_righe` | Cliente → trattative e preventivi; trattativa → preventivi (collegamento facoltativo, stesso cliente); responsabile → trattativa/preventivo; preventivo → righe → articoli, tranne le voci personalizzate. Il preventivo può generare al massimo un ordine. |
| Ordini e spedizioni | `ordini`, `ordine_righe`, `richieste_modifica`, `ddt`, `ddt_righe` | Ordine → righe e richieste di modifica; ordine può collegarsi a un Tecnico, a un preventivo e a un DDT. DDT → righe. |
| Catalogo e magazzino | `articoli`, `movimenti_magazzino`, `richieste_acquisto` | Gli articoli hanno categoria, codice EAN facoltativo e stato attivo; archiviare un articolo lo rende non attivo e lo nasconde da inventario e nuovi preventivi senza cancellare i legami storici. Ogni movimento e richiesta si riferisce a un articolo e a una persona; i movimenti possono riferirsi anche a un ordine. La quantità corrente è su `articoli.qty`, i cambiamenti sono in `movimenti_magazzino`. |
| Calendario e HR | `eventi`, `permessi`, `buste_paga` | Eventi riferiti a una persona e, facoltativamente, a un cliente; permessi e buste paga riferiti al dipendente, con persona che decide il permesso. |
| Comunicazioni | `comunicazioni`, `comunicazioni_letture`, `notifiche` | Comunicazione con autore e letture per persona; notifiche assegnate a una persona e marcate come lette. |
| Cronologia e numerazione | `storico`, `contatori` | `storico` appartiene esattamente a uno tra cliente, preventivo e ordine; `contatori` conserva le sequenze di codici. |
| Archivio ed eliminazioni | `richieste_eliminazione` | Scheda da eliminare, motivo, richiedente, decisione del CEO e data prevista; resta anche dopo l’eliminazione. Le schede archiviate hanno `archiviato_il`, `archiviato_da_id` e `motivo_archivio` nella propria tabella. |
| Vecchio log attività | `log_attivita` | Non più scritto né mostrato (#96): conserva le righe registrate fino ad allora. |
| Studio commercialista | `commercialista_log` | Registro descrittivo di invii e ricezioni; non è una connessione allo Studio. |
| Metadati documentali | `documenti` | Catalogo minimo di titolo, tipo e data; i file veri non sono archiviati in questa tabella. |

I vincoli del database rafforzano le regole applicative: codici univoci, quantità e periodi validi, sconti tra 0 e 100 e righe figlie eliminate insieme al documento quando previsto. Il diagramma riassume i legami principali; `db/schema.ts` resta la fonte precisa per colonne, indici e vincoli.

## Fruibilità

- **Accesso demo in un clic.** Se è impostato il segreto `DEMO_ACCOUNT`, la pagina di accesso mostra un pulsante per ruolo. Il browser invia solo il ruolo; la password la legge il server e l'accesso passa dagli stessi controlli (blocchi e registro accessi) di quello normale.
- **Visita guidata per ruolo.** Si apre al primo accesso di ogni persona e si riapre con «?» in alto.
- **Ricerca rapida (⌘K) estesa** a trattative, DDT, richieste di acquisto, telefono, P.IVA ed EAN; un articolo trovato apre la sua scheda.
- **Esportazioni** su `/esporta/<tipo>`: tutti i clienti, tutti i preventivi (solo CEO e Commerciale, perché contengono i margini), il calendario in CSV o `.ics`, l'analisi delle vendite e la valutazione dei clienti. Ogni download ricontrolla il ruolo sul server.
- **Analisi vendite** (CEO, Commerciale, Amministrazione): venduto, margine, conversione e valore in trattativa, per mese e per commerciale; valutazione dei clienti con punteggio 0–100, giorni medi per decidere e classi A/B/C/D (regole in `lib/analisi.ts`).

## Cosa è simulato

- La lettura OCR della bolla usa righe di esempio nell’interfaccia. Dopo aver ricevuto quei dati, il carico vero viene validato, applicato e registrato nel magazzino.
- La tabella `buste_paga` resta nel database con i dati già caricati, ma il gestionale non gestisce più le buste paga.
- La sezione documenti memorizza metadati, non file.
- “Segna inviato” registra che il preventivo è stato inviato manualmente; non spedisce un’email.
- “Invio al commercialista registrato” aggiorna il registro. Il pacchetto CSV/JSON si scarica localmente e non viene inviato allo Studio.
- Corriere e tracking sono annotati sul DDT e sull’ordine; non avviene una chiamata alle API del corriere.
- Le aziende e persone di esempio sono inventate; tutti i record demo usano indirizzi email `.example` per evitare invii reali.

## Avvio in locale

Serve Node.js 22.23, 24.22, 26.12 o più recente e la CLI Neon (`npm install --global neon`, poi `neon login`).

```sh
npm install
neon link                                    # progetto gestionaletorinidemo
neon env pull --branch dev --file .env.local # completa i valori richiesti in .env.example
npm run dev                                  # http://localhost:3000
```

Le credenziali demo non sono nel repository: `npm run db:account` crea gli account mancanti e scrive le password in `.credenziali-demo.txt`, escluso da git.

| Comando | Descrizione |
| --- | --- |
| `npm run typecheck` | Controlla i tipi TypeScript. Gira anche in GitHub Actions su ogni pull request, insieme a `npm test` (`.github/workflows/controlli.yml`). |
| `npm test` | Esegue i test presenti per regole di dominio, articoli, acquisti e scorta. |
| `npm run db:generate` | Genera una migrazione a partire dalle differenze in `db/schema.ts`. |
| `npm run db:migrate` | Applica le migrazioni al branch configurato. |
| `npm run db:seed` | Carica i dati dimostrativi. |
| `npm run db:seed -- --ripristina` | **Cancella i dati applicativi** e li ricarica; gli account restano. |
| `npm run db:account` | Crea gli account demo mancanti e chiude le registrazioni pubbliche. |

Il branch Neon `dev` è per lo sviluppo; `main` è online. I comandi `db:*` usano `.env.local`; per l’ambiente online si antepone `ENV_FILE=.env.produzione` dove indicato.

## Pubblicazione

```sh
npx cf auth login   # solo la prima volta
npm run deploy
```

Se è cambiato `db/schema.ts`, applica prima la migrazione al branch online con `ENV_FILE=.env.produzione npm run db:migrate`. I segreti `NEON_AUTH_*` sono configurati sul Worker e persistono tra pubblicazioni. In produzione la connessione database passa da Hyperdrive; in locale usa `DATABASE_URL`. Se cambia la password del database va aggiornata la configurazione Hyperdrive. Ogni nuovo dominio deve essere autorizzato anche in Neon Auth (`neon neon-auth domain add https://… --branch main`).

## Struttura del repository

| Percorso | Contenuto |
| --- | --- |
| `app/` | Pagine, layout, azioni server e documenti stampabili. |
| `components/` | Componenti dell’interfaccia. |
| `server/` | Scritture e regole operative, con validazione e controlli di ruolo. |
| `lib/` | Dominio, autorizzazioni, sessione, formati e pacchetti per lo Studio. |
| `db/` | Schema Drizzle e migrazioni PostgreSQL. |
| `scripts/` | Seed e gestione degli account demo. |
| `demo/index.html` | Prototipo statico originale. |

## Crediti

Progetto e modello dimostrativo a cura di:
- Grecia Zofai Lugar Castro (greciazofailugarcastro-web)
- Daniela Chiaravalloti (Dainchiara-sys)
- Simone Fanelli (Trust51Bit)
- Davide Contolini (Decoil)
- Jacopo D'Eria (jderia)
- Vlad Tkachenko (Vltka)

Interfaccia, regole operative, dati seed e contenuti applicativi originali: realizzati per GestionaleToriniDemo.

Tecnologie e librerie: Next.js, React, Vite, Vinext, Cloudflare Workers, Neon, Drizzle ORM, Zod, Vitest e PGlite. I rispettivi progetti mantengono i propri marchi e licenze.

## Licenza

Questo progetto è proprietario. Tutti i diritti sono riservati; non è concessa una licenza generale per copiare, modificare, distribuire o usare il software. I pacchetti di terze parti restano soggetti alle rispettive licenze. Vedi [`LICENSE`](LICENSE).
