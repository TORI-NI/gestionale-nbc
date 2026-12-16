"use client";
import { mostra } from "./toast";

/** #106: copia negli appunti il link completo per il cliente. */
export function CopiaLinkCliente({ percorso }: { percorso: string }) {
  const copia = async () => {
    const link = `${window.location.origin}${percorso}`;
    try {
      await navigator.clipboard.writeText(link);
      mostra({ ok: true, messaggio: "Link copiato: incollalo nell'email o nel messaggio al cliente" });
    } catch {
      window.prompt("Copia questo link per il cliente:", link);
    }
  };
  return (
    <button type="button" className="btn" onClick={copia}>
      Copia link per il cliente
    </button>
  );
}
