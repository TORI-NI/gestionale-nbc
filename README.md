# Bitrova Demo S.r.l. · Demo Gestionale Web

Versione dimostrativa snella, responsive e pronta per il web, costruita sui ruoli reali di **Bitrova Demo S.r.l.**:

- **CEO** (`N. Bartoli`): validatore finale (preventivi fuori soglia, modifiche tecniche, permessi) e visibilità completa.
- **Commerciale** (`M. Bianchi`): anagrafiche clienti, trattative Kanban, preventivi custom/periferiche (con export PDF) e calendario condiviso.
- **Magazziniere** (`G. Russo`): inventario, caricamento bolle con **OCR** (demo), preparazione ordini, **assegnazione ordini ai tecnici**, generatore **DDT** e gestione **corriere/tracking**.
- **Tecnico** (`L. Marini`): gestione e aggiornamento stato ordini assegnati, seriali e **richiesta modifica preventivi**.
- **Amministrazione** (`A. Conti`): HR, approvazione permessi/ferie (sincronizzati col calendario condiviso), pubblicazione **buste paga** e pacchetto mensile per il **commercialista esterno**.
- **In comune per tutti**: sezione **«Il mio spazio»** per profilo aziendale, comunicazioni interne, buste paga e richiesta permessi.

## Come pubblicare la demo online (da inviare al cliente)

Essendo un unico file statico (`index.html`) senza dipendenze server, puoi pubblicarla gratuitamente in 1 minuto:

1. **Netlify Drop:** vai su `https://app.netlify.com/drop` e trascina la cartella `gestionalenbc`. Ottieni subito un link HTTPS da inviare a Bitrova Demo S.r.l..
2. **Vercel:** esegui `npx vercel --prod` dentro la cartella `gestionalenbc`.
3. **Cloudflare Pages / GitHub Pages:** carica `index.html` su un repository e abilita Pages.
