/** Filtri per giorno dei registri (attività e accessi), con i giorni dell'ora italiana. */

const formatoRoma = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

export function dataValida(v?: string) {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
  const d = new Date(v + "T00:00:00.000Z");
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? undefined : v;
}

/** Converte la mezzanotte italiana in UTC, rispettando anche i cambi dell'ora legale. */
export function inizioGiornoRoma(iso: string) {
  const [anno, mese, giorno] = iso.split("-").map(Number);
  const obiettivo = Date.UTC(anno, mese - 1, giorno);
  let utc = obiettivo;
  for (let i = 0; i < 2; i++) {
    const parti = Object.fromEntries(formatoRoma.formatToParts(new Date(utc)).map((p) => [p.type, p.value]));
    const localeComeUtc = Date.UTC(
      Number(parti.year), Number(parti.month) - 1, Number(parti.day),
      Number(parti.hour), Number(parti.minute), Number(parti.second),
    );
    utc += obiettivo - localeComeUtc;
  }
  return new Date(utc);
}

export function giornoSuccessivo(iso: string) {
  const [anno, mese, giorno] = iso.split("-").map(Number);
  return new Date(Date.UTC(anno, mese - 1, giorno + 1)).toISOString().slice(0, 10);
}
