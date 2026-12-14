# GestionaleToriniDemo

Gestionale web per preventivi, officina, magazzino, HR e documenti. Next.js 16 su Cloudflare Workers (tramite [vinext](https://github.com/cloudflare/vinext)), database e accessi su Neon.

Online: <https://gestionaletorinidemo.deadmedia.store>

Azienda, persone e dati caricati sono **inventati**. La demo statica originale è in [`demo/index.html`](demo/index.html).

## Ruoli

| Ruolo | Vede e fa |
| --- | --- |
| CEO | Tutto. Approva sconti oltre l'8%, modifiche tecniche, permessi. |
| Commerciale | Clienti, trattative, preventivi. Consulta gli ordini. |
| Magazziniere | Assegna gli ordini (e scarica i pezzi), inventario, DDT, spedizioni. |
| Tecnico | Solo gli ordini assegnati a sé: stato, seriali, note, richieste di modifica. |
| Amministrazione | Permessi, buste paga, account dei dipendenti, commercialista. |

Tutti hanno calendario e «Il mio spazio». I permessi si controllano sul server, in ogni pagina e in ogni azione: regole in `lib/dominio.ts` e `server/`.

## Avvio in locale

Serve Node 22.23, 24.22, 26.12 o più recente e la CLI di Neon (`npm i -g neon`, poi `neon login`).

```sh
npm install
neon link                                    # progetto gestionaletorinidemo
neon env pull --branch dev --file .env.local # poi completa con i valori di .env.example
npm run dev                                  # http://localhost:3000
```

Le credenziali demo non sono nel repository, che è pubblico: `npm run db:account` crea gli account mancanti e scrive le password in `.credenziali-demo.txt`, ignorato da git.

| Comando | Cosa fa |
| --- | --- |
| `npm run typecheck`, `npm test` | Controllo dei tipi, test dei calcoli e dei ruoli |
| `npm run db:generate` | Crea una migrazione dopo una modifica a `db/schema.ts` |
| `npm run db:migrate` | Applica le migrazioni |
| `npm run db:seed -- --ripristina` | **Cancella tutto** e ricarica i dati demo (gli account restano) |
| `npm run db:account` | Crea gli account mancanti e chiude la registrazione pubblica |

Il branch Neon `dev` è per lo sviluppo, `main` è quello online. I comandi `db:*` lavorano su `dev`; per `main` si antepone `ENV_FILE=.env.produzione`.

## Pubblicazione

```sh
npx cf auth login   # solo la prima volta
npm run deploy
```

Se è cambiato `db/schema.ts`, prima di pubblicare va migrato il branch online: `ENV_FILE=.env.produzione npm run db:migrate`.

I segreti (`NEON_AUTH_*`) sono già sul Worker e restano tra una pubblicazione e l'altra. Il database passa da Hyperdrive: se cambia la sua password va aggiornata lì con `npx cf hyperdrive replace`. Un nuovo dominio va autorizzato con `neon neon-auth domain add https://… --branch main`.

## Com'è fatto

- `app/` pagine · `components/` interfaccia · `server/` azioni (tutte le scritture) · `lib/` regole, sessione, formati · `db/` schema e migrazioni · `scripts/` dati demo e account.
- Nessun dipendente è admin su Neon Auth: gli account li gestisce il server con un account di servizio, così le regole dell'app non si possono aggirare.

## Non ancora reale

- Lettura OCR delle bolle: usa un documento di esempio (il carico in magazzino però è vero).
- Buste paga e documenti: si registra il nome del file, non il PDF.
- «Segna inviato» non spedisce email.
