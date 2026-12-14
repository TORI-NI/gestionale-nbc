# Pubblicare il gestionale su un host Node sempre attivo

Il gestionale è un'app Next.js che gira con Node 24 (vedi `.nvmrc`). Non servono Vercel o servizi esterni oltre al database Neon.

## 1. Preparare la build (sul PC o sull'host)

```
npm ci
npm run build:host
```

Il comando crea `.next/standalone`: una cartella autonoma con `server.js`, le librerie necessarie e i file statici.

## 2. Variabili d'ambiente sull'host

Le variabili sono elencate in `.env.local.example`. Sull'host vanno impostate nel pannello dell'hosting o in un file `.env` accanto a `server.js`, **mai** nel repository:

- `DATABASE_URL`: stringa di connessione Neon (pooled)
- `SESSION_SECRET`: stringa lunga e casuale
- `NEXT_PUBLIC_DEMO_MODE=0` per l'uso reale (va impostata **prima** della build, perché viene inclusa nel codice del browser)
- `SITO_ORIGINI`, `SITO_API_KEY`: collegamento con il sito vetrina
- `SMTP_*`: posta per la trasmissione al commercialista
- `PORT` e `HOSTNAME`: porta e indirizzo su cui ascoltare (es. `PORT=3000 HOSTNAME=0.0.0.0`)

## 3. Avvio

```
node server.js
```

dentro la cartella `.next/standalone` caricata sull'host (oppure `npm run start:host` dalla cartella del progetto). Conviene farlo gestire da un servizio che lo riavvia da solo (systemd, PM2 o il gestore dell'hosting) e metterlo dietro HTTPS.

## Quale hosting va bene (confronto)

Ci sono due cose diverse da pubblicare, e non tutte le piattaforme vanno bene per entrambe.

| Cosa | Di cosa ha bisogno | Dove si può pubblicare |
|---|---|---|
| **Prototipo statico** `index-8.html` (cartella principale) | Nulla: è un unico file HTML, i dati restano nel browser | Netlify Drop, GitHub Pages, Cloudflare Pages, qualsiasi spazio web |
| **Gestionale** (`webapp/`) | Un server Node: accesso dello staff, sessioni, API, database | Host Node sempre attivo (consigliato), oppure piattaforme con supporto Next.js: Vercel, Netlify, Cloudflare (Workers con adattatore OpenNext) |

### Prototipo statico da mostrare al cliente

Per una demo veloce da inviare a Bitrova Demo S.r.l. va bene il prototipo `index-8.html`: dati inventati, nessun server.

1. **Netlify Drop**: su https://app.netlify.com/drop si trascina una cartella che contiene solo `index-8.html` rinominato in `index.html`. Si ottiene subito un link HTTPS.
2. **Vercel**: `npx vercel --prod` dentro quella cartella (senza installazioni globali).
3. **Cloudflare Pages / GitHub Pages**: si carica `index.html` su un repository e si abilita Pages. Attenzione: con GitHub Pages il sito è pubblico, e su un repository privato serve un piano a pagamento.

Non caricare mai la cartella `webapp/` o file `.env` su questi servizi "trascina e pubblica".

### Gestionale (webapp)

Il gestionale **non** funziona su Netlify Drop o GitHub Pages: senza server non ci sono accesso, sessioni né API. Le strade sono:

- **Host Node sempre attivo** (quello dell'azienda): build autonoma descritta sopra. È la scelta consigliata: nessun limite di piattaforma e dati sotto il vostro controllo.
- **Vercel, Netlify o Cloudflare** con il supporto per Next.js: funzionano, ma sono piattaforme "serverless", cioè senza memoria tra una richiesta e l'altra. Per questo serve **obbligatoriamente il database Neon** (`DATABASE_URL`): senza, candidature, interventi e trasmissioni al commercialista andrebbero persi. Anche il limite di invii delle API pubbliche va spostato sul database (vedi issue 8 in `ISSUES-DA-FARE.md`).
- Su Cloudflare il supporto passa dall'adattatore OpenNext: verificare la compatibilità con la versione di Next.js in uso prima di sceglierlo.

In ogni caso le variabili segrete si impostano nel pannello della piattaforma, mai nei file caricati, e per l'uso reale `NEXT_PUBLIC_DEMO_MODE=0`.
