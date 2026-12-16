/** Calendario in formato iCalendar (.ics): si importa in Google Calendar, Outlook e Calendario di Apple. */

export type EventoIcs = { uid: string; data: string; ora: string; titolo: string; descrizione: string; durataMinuti?: number };

// RFC 5545: virgole, punti e virgola, backslash e a capo vanno protetti
const testo = (v: string) => v.replace(/[\;,]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");
const compatta = (data: string, ora: string) => `${data.replaceAll("-", "")}T${ora.slice(0, 5).replace(":", "")}00`;

export function creaIcs(nome: string, eventi: EventoIcs[], adesso = new Date()): string {
  const timbro = adesso.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const righe = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GestionaleToriniDemo//Calendario//IT",
    `X-WR-CALNAME:${testo(nome)}`,
    "X-WR-TIMEZONE:Europe/Rome",
    ...eventi.flatMap((e) => [
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTAMP:${timbro}`,
      `DTSTART;TZID=Europe/Rome:${compatta(e.data, e.ora)}`,
      `DURATION:PT${e.durataMinuti ?? 60}M`,
      `SUMMARY:${testo(e.titolo)}`,
      `DESCRIPTION:${testo(e.descrizione)}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return righe.join("\r\n") + "\r\n";
}
