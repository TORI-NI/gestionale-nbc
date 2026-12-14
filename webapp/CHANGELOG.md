# Registro delle modifiche

## 0.1.1 · 14 dicembre 2026
- L'azienda della demo si chiama ora **Bitrova Demo S.r.l.** (gestionale, home, PDF, documenti); email degli utenti demo su `@demo.it`, logo «BD».

## 0.1.0 · 12 dicembre 2026 · prima versione

Prima versione del gestionale come webapp, a partire dal prototipo `index-8.html`.

### Aggiunto
- Porting completo di `index-8.html` in React + Next.js, con la stessa grafica (tema chiaro e scuro).
- Accesso dello staff lato server: cookie di sessione firmato, ruoli, blocco dopo tentativi falliti, scadenza per inattività, registro accessi.
- Home interna con Assistenza tecnica per i dipendenti, Lavora con noi e accesso al gestionale.
- Sezione "Lavora con noi": posizioni e candidature, gestite da Amministrazione.
- Sezione "Interventi e assistenza": richieste dal banco, telefono, email o interne, con tecnico, data, ore, note e storico.
- Trasmissione dei preventivi accettati al commercialista: CSV per Excel e PDF via email o PEC (simulata in demo), con storico degli invii.
- API protette per il futuro collegamento con il sito vetrina (`/api/pubblico/posizioni`, `/api/pubblico/candidature`, `/api/pubblico/assistenza`) e pagina Impostazioni › Sito vetrina.
- Dati demo chiaramente fittizi e demo guidata in 17 passi.
- Build autonoma per un host Node sempre attivo (`npm run build:host`, `DEPLOY.md`).
- Ambiente isolato: Node 24 fissato, dipendenze solo locali.

### Deciso
- Il gestionale è solo interno: nessun accesso per i clienti (niente area clienti né consultazione dello stato delle pratiche). L'accettazione dei preventivi la registra il commerciale.
- Il gestionale non emette fatture: le emette il commercialista con il proprio gestionale.

### Da fare
- Approvazione dello schema del database e creazione delle tabelle su Neon (branch `production` e `demo`).
- Pubblicazione sull'hosting dell'azienda.
- Collegamento del sito vetrina.
