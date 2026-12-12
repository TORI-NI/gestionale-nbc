/* Dopo "next build": copia i file statici dentro .next/standalone, così la cartella si può
   caricare da sola sull'host e avviare con "node server.js". Nessun segreto viene copiato. */
import { cpSync, existsSync, readdirSync } from 'node:fs';
const dest = '.next/standalone';
if (!existsSync(dest)) { console.error('Manca .next/standalone: esegui prima "npm run build".'); process.exit(1); }
cpSync('.next/static', dest + '/.next/static', { recursive: true });
if (existsSync('public')) cpSync('public', dest + '/public', { recursive: true });
const env = readdirSync(dest).filter(f => f.startsWith('.env'));
if (env.length) console.warn('Attenzione: nella cartella ci sono ' + env.join(', ') + ' con possibili segreti. Non condividerla: imposta le variabili sull\'host.');
console.log('Pronto: carica la cartella .next/standalone sull\'host e avvia "node server.js" con le variabili di .env.local.example.');
