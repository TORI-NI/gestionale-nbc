/** CSV pensati per Excel in italiano: separatore ";", BOM per gli accenti, importi con la virgola. */

// Le virgolette proteggono i separatori; l'apice iniziale evita che Excel esegua un testo come formula.
export const cella = (v: string | number | null | undefined) => {
  const t = typeof v === "number" ? String(v).replace(".", ",") : (v ?? "");
  return `"${(/^[=+\-@\t\r]/.test(t) && typeof v !== "number" ? "'" + t : t).replaceAll('"', '""')}"`;
};

export const importo = (n: number) => n.toFixed(2).replace(".", ",");

export const creaCsv = (intestazione: string[], righe: (string | number | null | undefined)[][]) =>
  "﻿" + [intestazione, ...righe].map((r) => r.map(cella).join(";")).join("\r\n");
