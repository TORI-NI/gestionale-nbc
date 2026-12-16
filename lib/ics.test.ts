import { describe, expect, it } from "vitest";
import { creaIcs } from "./ics";

describe("ics", () => {
  const ics = creaIcs("Calendario", [{ uid: "evento-1@gt", data: "2026-12-16", ora: "09:30:00", titolo: "Consegna; Rossi, Srl", descrizione: "riga1\nriga2" }], new Date("2026-12-16T08:00:00Z"));
  it("scrive data e ora locali di Roma", () => {
    expect(ics).toContain("DTSTART;TZID=Europe/Rome:20261216T093000");
    expect(ics).toContain("DTSTAMP:20261216T080000Z");
  });
  it("protegge i caratteri speciali", () => {
    expect(ics).toContain(String.raw`SUMMARY:Consegna\; Rossi\, Srl`);
    expect(ics).toContain("DESCRIPTION:riga1\\nriga2");
  });
  it("usa CRLF ed è un calendario completo", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
  });
});
