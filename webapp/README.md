# Gestionale NB Computers · webapp

Gestionale interno di NB Computers (vendita computer, PC desktop assemblati su misura, installazione di componenti e software, assistenza tecnica). Nasce dal prototipo `index-8.html` nella cartella principale, di cui mantiene tutta la grafica, ed è scritto in React con il framework Next.js.

Il gestionale è **solo per dipendenti e titolare**: i clienti non hanno alcun accesso.

## Cosa fa

- **Home interna**: Assistenza tecnica per i dipendenti, Lavora con noi (posizioni aperte e candidature) e accesso al gestionale.
- **Accesso dello staff**: ruoli (amministratore, commerciale, accoglienza, amministrazione, logistica, magazzino, tecnico), blocco dopo tentativi falliti, sessione con scadenza per inattività, registro accessi.
- **Percorso di vendita**: richieste, clienti, trattative, calendario, preventivi con approvazione degli sconti, accettazione registrata dal commerciale, ordini.
- **Magazzino e consegne**: giacenze per sede, trasferimenti con DDT, ricevimento merce, assemblaggio con collaudo e seriali, spedizioni con tracking.
- **Interventi e assistenza**: richieste dal banco, al telefono, via email o interne, con tecnico, data, ore lavorate, note e storico degli stati.
- **Commercialista**: il gestionale non emette fatture. I preventivi accettati si trasmettono al commercialista come CSV per Excel più PDF, via email o PEC, con lo storico degli invii.
- **Lavora con noi**: posizioni e candidature gestite da Amministrazione.
- **Sito vetrina**: API protette (`/api/pubblico/...`) per collegare in futuro il sito dell'azienda (candidature, richieste di assistenza, posizioni aperte).
- **Demo guidata** in 17 passi con dati chiaramente fittizi (nomi «Demo», email `@esempio.it`, numeri 000).

## Avvio in locale

Serve Node 24 (vedi `.nvmrc`). Tutto resta nella cartella del progetto: nessuna installazione globale.

```
cd webapp
npm ci
cp .env.local.example .env.local   # poi compila i valori (il file non va mai su git)
npm run dev
```

Poi apri http://localhost:3000.

### Accessi demo

In modalità demo (`NEXT_PUBLIC_DEMO_MODE=1`) gli utenti dimostrativi entrano con la password `demo` (nella pagina di accesso basta cliccare un nome). In uso reale queste credenziali non valgono: gli utenti stanno nel database con password cifrate.

| Utente | Ruolo | Email |
|---|---|---|
| N. Bartoli | Amministratore | n.bartoli@nbcomputers.it |
| M. Bianchi | Commerciale | m.bianchi@nbcomputers.it |
| L. Verdi | Commerciale | l.verdi@nbcomputers.it |
| R. Gialli | Accoglienza e banco | r.gialli@nbcomputers.it |
| A. Conti | Amministrazione | a.conti@nbcomputers.it |
| S. Conti | Logistica e acquisti | s.conti@nbcomputers.it |
| G. Russo | Magazzino | g.russo@nbcomputers.it |
| L. Marini | Tecnico | l.marini@nbcomputers.it |

Senza `DATABASE_URL` l'app funziona in modalità locale (dati nel browser e nella memoria del server); con `DATABASE_URL` usa il database Neon (Postgres).

## Struttura

| Cartella | Contenuto |
|---|---|
| `app/` | pagina principale, stile e API del server (`app/api/...`) |
| `components/` | interfaccia: home, accesso, menu, viste, finestre, demo guidata |
| `lib/` | dati, regole di business, sessione, database, commercialista, assistenza, API pubbliche |
| `scripts/` | preparazione della build per l'hosting |

## Sicurezza

- Le variabili segrete (`DATABASE_URL`, `SESSION_SECRET`, `SITO_API_KEY`, `SMTP_*`) stanno solo in `.env.local` o nel pannello dell'hosting, mai nel repository.
- In uso reale (`NEXT_PUBLIC_DEMO_MODE=0`) `SESSION_SECRET` è obbligatoria, di almeno 32 caratteri.
- Le API pubbliche accettano solo i domini in `SITO_ORIGINI` o la chiave `SITO_API_KEY`, con campo anti-bot, consenso privacy e limite di invii.

## Pubblicazione

Vedi [DEPLOY.md](DEPLOY.md): build autonoma per un host Node sempre attivo.

## Stato

Vedi [CHANGELOG.md](CHANGELOG.md). Il database Neon non è ancora stato creato: lo schema proposto è in attesa di approvazione.
