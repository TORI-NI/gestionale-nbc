# Cosa manca: bozze di issue per i collaboratori

Stato al 12 dicembre 2026. La webapp funziona in **modalità demo** (dati fittizi, nel browser e nella memoria del server). Le bozze qui sotto sono pronte per diventare issue su GitHub. Ognuna ha priorità, etichette, descrizione e criteri di completamento.

Ordine consigliato: 1 → 2 → 3 → 4, poi le altre in parallelo.

| # | Titolo | Priorità | Etichette | Dipende da |
|---|---|---|---|---|
| 1 | Creare il database su Neon con migrazioni e dati demo | Alta | database, backend | approvazione dello schema |
| 2 | Allineare il salvataggio dei dati allo schema approvato | Alta | database, backend | 1 |
| 3 | Gestire gli utenti reali dello staff e disattivare la demo | Alta | sicurezza, backend | 1 |
| 4 | Pubblicare il gestionale sull'hosting aziendale | Alta | deploy | 1, 3 e accesso all'hosting |
| 5 | Attivare l'invio reale al commercialista (email e PEC) | Media | commercialista | 4 |
| 6 | Collegare il sito vetrina alle API pubbliche | Media | sito-vetrina, API | 4 |
| 7 | Inserire testi, contatti e informative privacy reali | Media | contenuti, privacy | — |
| 8 | Rafforzare la sicurezza prima dell'uso reale | Media | sicurezza | 4 |
| 9 | Aggiungere test automatici | Media | test | — |
| 10 | Sostituire le funzioni simulate o nasconderle | Bassa | integrazioni | 4 |
| 11 | Caricare i curriculum e i PDF come file | Bassa | archivio-file | 1 |
| 12 | Backup ed esportazione dei dati | Bassa | database, deploy | 1 |

---

## 1. Creare il database su Neon con migrazioni e dati demo
**Priorità:** alta · **Etichette:** database, backend

Il progetto Neon esiste ma è vuoto. Lo schema proposto (55 tabelle in 13 aree) è descritto nel documento di schema ed è in attesa di approvazione.

**Da fare**
- Scrivere le migrazioni numerate in `webapp/db/migrazioni/` (`001_schema.sql`, …) e la tabella `schema_migrazioni`.
- Aggiungere il comando `npm run db:migra`, che applica solo le migrazioni nuove.
- Creare il branch Neon `demo` e il comando `npm run db:demo`, che lo riempie con dati chiaramente fittizi (nomi «Demo», email `@esempio.it`, numeri 000).
- Il branch `production` parte vuoto: solo sedi, listini, impostazioni e utenti dello staff.

**Completata quando**
- `npm run db:migra` crea tutte le tabelle su un branch vuoto e, rilanciato, non fa nulla.
- Il branch `demo` mostra la demo guidata completa; `production` non contiene dati finti.
- La stringa di connessione sta solo in `.env.local` o nel pannello dell'hosting.

## 2. Allineare il salvataggio dei dati allo schema approvato
**Priorità:** alta · **Etichette:** database, backend

Oggi, con `DATABASE_URL`, `lib/statedb.js` salva ogni record intero in una colonna `dati` (jsonb), una tabella per sezione. Lo schema approvato invece ha colonne vere, righe separate (es. `righe_preventivo`) e relazioni. Inoltre la tabella `documenti_fatturazione` non esiste più: va sostituita dallo stato "da trasmettere/trasmesso" del preventivo e da `trasmissioni_commercialista`.

**Da fare**
- Riscrivere lettura e scrittura per sezione (clienti, preventivi, ordini, magazzino…) sulle tabelle dello schema.
- Salvare i singoli cambiamenti invece dell'intero stato, mantenendo il controllo dei conflitti tra colleghi.
- Spostare su database anche candidature, interventi e trasmissioni al commercialista (oggi in memoria del server in modalità locale).

**Completata quando**
- Dopo un riavvio del server tutti i dati restano.
- Due utenti che lavorano insieme non si sovrascrivono a vicenda.
- La demo guidata funziona uguale sul branch `demo`.

## 3. Gestire gli utenti reali dello staff e disattivare la demo
**Priorità:** alta · **Etichette:** sicurezza, backend

**Da fare**
- Schermata (solo amministratore) per creare, modificare, disattivare gli utenti e assegnare ruolo e sede.
- Primo accesso con password temporanea e cambio obbligatorio; cambio password dal profilo; reimpostazione da parte dell'amministratore.
- Password cifrate con bcrypt (già previsto in `lib/db.js`).
- Con `NEXT_PUBLIC_DEMO_MODE=0`: niente accesso rapido, niente cambio utente senza password, niente utenti `demo`.

**Completata quando**
- In modalità reale si entra solo con credenziali personali.
- Blocco dopo tentativi falliti e scadenza della sessione funzionano con il database.

## 4. Pubblicare il gestionale sull'hosting aziendale
**Priorità:** alta · **Etichette:** deploy · **Serve:** accesso all'hosting

**Da fare**
- Verificare che l'host abbia Node 24.
- `npm run build:host` e caricare `.next/standalone` (vedi `DEPLOY.md`).
- Impostare le variabili nel pannello dell'hosting (`DATABASE_URL`, `SESSION_SECRET` di almeno 32 caratteri, `NEXT_PUBLIC_DEMO_MODE=0`, `SMTP_*`, `SITO_*`, `PORT`).
- Avvio automatico e riavvio in caso di errore (systemd, PM2 o gestore dell'hosting); HTTPS con certificato valido.

**Completata quando**
- Il gestionale risponde in HTTPS sull'indirizzo aziendale e si riavvia da solo.
- Nessun segreto è presente nei file caricati.

## 5. Attivare l'invio reale al commercialista (email e PEC)
**Priorità:** media · **Etichette:** commercialista

Oggi l'invio è simulato in demo e senza `SMTP_*`. Il codice usa nodemailer quando la posta è configurata.

**Da fare**
- Configurare la casella di invio (e la PEC, se usata) con le variabili `SMTP_*`.
- Concordare con il commercialista il tracciato del CSV (colonne, separatore, IVA) ed eventualmente l'import nel suo gestionale.
- Valutare i canali "cartella condivisa (SFTP)" e "software del commercialista (API)", già previsti ma disattivati.

**Completata quando**
- Il commercialista riceve e importa un file di prova senza correzioni manuali.
- Ogni invio resta nello storico con esito e ricevuta.

## 6. Collegare il sito vetrina alle API pubbliche
**Priorità:** media · **Etichette:** sito-vetrina, API

Le API esistono già: `GET /api/pubblico/posizioni`, `POST /api/pubblico/candidature`, `POST /api/pubblico/assistenza` (vedi Impostazioni › Sito vetrina).

**Da fare**
- Impostare `SITO_ORIGINI` con il dominio del sito e, se il sito chiama dal suo server, `SITO_API_KEY`.
- Inserire nel sito i moduli (esempio pronto in Impostazioni › Sito vetrina), con campo anti-bot e consenso privacy.
- Creare la tabella `registro_api_sito` e registrare ogni chiamata, anche rifiutata.

**Completata quando**
- Una candidatura e una richiesta inviate dal sito compaiono nel gestionale.
- Un dominio non autorizzato riceve errore 403.

## 7. Inserire testi, contatti e informative privacy reali
**Priorità:** media · **Etichette:** contenuti, privacy

**Da fare**
- Sostituire i testi di esempio della home (vantaggi di Lavora con noi, descrizioni) e le posizioni di prova.
- Far rivedere a chi si occupa di privacy le informative di candidature e assistenza (oggi testo provvisorio) e collegarle.
- Cancellazione o anonimizzazione automatica delle candidature dopo il periodo indicato (oggi 24 mesi).

**Completata quando**
- Nessun testo di esempio è visibile in modalità reale; informative approvate.

## 8. Rafforzare la sicurezza prima dell'uso reale
**Priorità:** media · **Etichette:** sicurezza

**Da fare**
- Intestazioni di sicurezza (Content-Security-Policy, HSTS, X-Frame-Options).
- Limite di invii delle API pubbliche condiviso (oggi in memoria del singolo server).
- Controllo delle dipendenze con `npm audit` periodico (oggi disattivato in `.npmrc` per lo sviluppo).
- Revisione dei permessi per ruolo su ogni API del server.

**Completata quando**
- Revisione di sicurezza senza problemi aperti di gravità alta.

## 9. Aggiungere test automatici
**Priorità:** media · **Etichette:** test

**Da fare**
- Test delle funzioni di base: controllo P.IVA e codice fiscale, totali e IVA, CSV e PDF per il commercialista.
- Test end-to-end (Playwright): accesso e blocco, preventivo → approvazione → accettazione → ordine, trasmissione al commercialista, richiesta di assistenza, candidatura, API pubbliche con dominio non autorizzato.
- Esecuzione automatica a ogni pull request.

**Completata quando**
- I test girano in automatico e passano sul branch principale.

## 10. Sostituire le funzioni simulate o nasconderle
**Priorità:** bassa · **Etichette:** integrazioni

Nel prototipo alcune funzioni sono simulate: tracking dei corrieri, lettura OCR delle bolle, centralino AI e chat, stampanti in rete, sincronizzazioni.

**Da fare**
- Decidere per ciascuna se integrarla davvero (con quale fornitore) o nasconderla in modalità reale dai "Moduli attivi".

**Completata quando**
- In modalità reale non resta nessuna funzione che finge di funzionare.

## 11. Caricare i curriculum e i PDF come file
**Priorità:** bassa · **Etichette:** archivio-file

Oggi le candidature hanno solo un link al CV. Con l'object storage di Neon (o altro archivio) si possono caricare i file e salvare i PDF di preventivi e DDT, con link sicuri e a scadenza.

**Completata quando**
- Un CV caricato si apre solo dallo staff autorizzato.

## 12. Backup ed esportazione dei dati
**Priorità:** bassa · **Etichette:** database, deploy

**Da fare**
- Backup automatico del database (dump) con conservazione definita e prova di ripristino.
- Esportazione CSV/Excel delle sezioni principali dal gestionale.

**Completata quando**
- Un ripristino di prova su un branch Neon separato va a buon fine.
