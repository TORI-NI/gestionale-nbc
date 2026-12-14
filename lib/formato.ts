const FUSO = "Europe/Rome";

const euroFmt = new Intl.NumberFormat("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: "always" });
export const euro = (n: number) => "€ " + euroFmt.format(n);

/** "2026-12-14" → "14/12/2026" */
export const giorno = (iso: string) => iso.split("-").reverse().join("/");

const istanteFmt = new Intl.DateTimeFormat("it-IT", {
  timeZone: FUSO,
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});
export const istante = (d: Date) => istanteFmt.format(d).replace(",", "");

const isoFmt = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO });
/** Data di calendario italiana in formato ISO, indipendente dal fuso del server. */
export const isoData = (d: Date) => isoFmt.format(d);
export const oggi = () => isoData(new Date());

export function aggiungiGiorni(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Lunedì della settimana che contiene la data. */
export function lunedi(iso: string): string {
  const g = new Date(iso + "T00:00:00Z").getUTCDay();
  return aggiungiGiorni(iso, -((g + 6) % 7));
}

const giornoSettimanaFmt = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", weekday: "short" });
export const giornoSettimana = (iso: string) => giornoSettimanaFmt.format(new Date(iso + "T00:00:00Z"));

const meseFmt = new Intl.DateTimeFormat("it-IT", { timeZone: "UTC", month: "long", year: "numeric" });
/** "2026-11-01" → "Novembre 2026" */
export function mese(iso: string): string {
  const s = meseFmt.format(new Date(iso.slice(0, 7) + "-01T00:00:00Z"));
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export const periodo = (dal: string, al: string) => (dal === al ? giorno(dal) : `${giorno(dal)} → ${giorno(al)}`);

export const iniziali = (nome: string) =>
  nome
    .split(/[ .]+/)
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** "2026-12" → primo giorno del mese e primo del mese dopo (escluso). */
export function confiniMese(anno_mese: string) {
  const [a, m] = anno_mese.split("-").map(Number);
  return { inizio: `${anno_mese}-01`, fine: new Date(Date.UTC(a, m, 1)).toISOString().slice(0, 10) };
}
