"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { OGNI_MS, puoAggiornare } from "@/lib/aggiornamento";

const CAMPI = "input, textarea, select, [contenteditable=true]";

const statoPagina = () => ({
  visibile: document.visibilityState === "visible",
  finestraAperta: document.querySelector("dialog[open]") !== null,
  staScrivendo: document.activeElement?.matches(CAMPI) ?? false,
});

/**
 * Tiene la pagina allineata a ciò che fanno i colleghi: ogni tanto, e quando si torna sulla scheda,
 * rilegge i dati dal server senza ricaricare la pagina (scroll e campi restano dove sono).
 */
export function AggiornamentoAutomatico() {
  const router = useRouter();
  useEffect(() => {
    const aggiorna = () => {
      if (puoAggiornare(statoPagina())) router.refresh();
    };
    const timer = setInterval(aggiorna, OGNI_MS);
    document.addEventListener("visibilitychange", aggiorna);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", aggiorna);
    };
  }, [router]);
  return null;
}
