'use client';
/* Impostazioni › Sito vetrina: come il sito dell'azienda si collega al gestionale (i clienti non accedono al gestionale) */
import { Tag } from './ui';

const API = [
  ['GET', '/api/pubblico/posizioni', 'Posizioni aperte da mostrare in "Lavora con noi"', 'Amministrazione › Lavora con noi'],
  ['POST', '/api/pubblico/candidature', 'Invio di una candidatura', 'Amministrazione › Lavora con noi'],
  ['POST', '/api/pubblico/assistenza', 'Apertura di una richiesta di assistenza tecnica', 'Ordine e magazzino › Interventi e assistenza'],
];
const ESEMPIO = `<form id="assistenza">
  <input name="nome" required> <input name="email" type="email" required>
  <select name="tipo"><option>Riparazione PC o portatile</option><option>Installazione software</option></select>
  <textarea name="descr" required></textarea>
  <input name="sito" style="display:none" tabindex="-1">   <!-- trappola anti-bot: lasciare vuoto -->
  <label><input name="consenso" type="checkbox" required> Acconsento al trattamento dei dati</label>
  <button>Invia</button>
</form>
<script>
document.getElementById('assistenza').addEventListener('submit', async e => {
  e.preventDefault();
  const dati = Object.fromEntries(new FormData(e.target));
  dati.consenso = !!dati.consenso;
  const r = await fetch('https://INDIRIZZO-DEL-GESTIONALE/api/pubblico/assistenza', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(dati) });
  const j = await r.json();
  alert(r.ok ? 'Richiesta aperta: codice ' + j.ok : j.error);
});
</script>`;

export function SitoVetrina() {
  return <div className="grid side2">
    <div className="card p0"><div style={{ padding: '12px 14px 0' }}><h2>Collegamento con il sito vetrina</h2>
      <p className="small mut" style={{ marginTop: 0 }}>Il sito vetrina dell'azienda può inviare al gestionale candidature e richieste di assistenza e mostrare le posizioni aperte. I clienti non accedono mai al gestionale: è solo per dipendenti e titolare. La sezione "Lavora con noi" della home usa già la stessa API delle candidature.</p></div>
      <table><thead><tr><th>Metodo</th><th>Indirizzo</th><th>A cosa serve</th><th>Dove arriva</th></tr></thead><tbody>
        {API.map(a => <tr key={a[1]}><td><Tag t={a[0]} c={a[0] === 'GET' ? 'blu' : 'vio'} /></td><td><code>{a[1]}</code></td><td>{a[2]}</td><td className="small">{a[3]}</td></tr>)}</tbody></table>
      <div style={{ padding: 14 }}><h2>Esempio da inserire nel sito vetrina</h2>
        <pre style={{ maxHeight: 320, overflow: 'auto', background: 'var(--soft)', padding: 10, borderRadius: 8, fontSize: 12, margin: 0 }}>{ESEMPIO}</pre></div></div>
    <div className="card small"><h2>Sicurezza</h2>
      <p>Il gestionale accetta le chiamate solo da:</p>
      <ul style={{ paddingLeft: 18 }}><li>i domini del sito vetrina elencati in <code>SITO_ORIGINI</code> (chiamate dal browser);</li><li>il server del sito vetrina con la chiave <code>SITO_API_KEY</code> nell'intestazione <code>X-Api-Key</code>.</li></ul>
      <p>Le due impostazioni stanno solo nel file <code>.env.local</code> del server, mai nel codice. Ogni invio passa anche dal campo trappola anti-bot, dal consenso privacy obbligatorio e da un limite di invii ravvicinati.</p>
      <div className="alert a-blu" style={{ marginBottom: 0 }}>Quando il sito vetrina verrà rifatto, basterà indicare il suo indirizzo in <code>SITO_ORIGINI</code> e usare questi tre indirizzi nei suoi moduli.</div></div>
  </div>;
}
