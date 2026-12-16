"use client";
import { useEffect, useState } from "react";
import type { Esito } from "@/lib/esito";
import { Link } from "./link";

type Voce = { id: number; testo: string; ok: boolean; link?: Esito["link"] };
const EVENTO = "gestionale:toast";

export function mostra({ messaggio, ok, link }: Pick<Esito, "messaggio" | "ok" | "link">) {
  if (messaggio) window.dispatchEvent(new CustomEvent(EVENTO, { detail: { testo: messaggio, ok, link } }));
}

let prossimoId = 0;

export function Toast() {
  const [voci, setVoci] = useState<Voce[]>([]);
  useEffect(() => {
    const aggiungi = (e: Event) => {
      const voce = { id: ++prossimoId, ...(e as CustomEvent<Omit<Voce, "id">>).detail };
      setVoci((v) => [...v.slice(-1), voce]);
      setTimeout(() => setVoci((v) => v.filter((x) => x.id !== voce.id)), voce.ok ? 3800 : voce.link ? 12000 : 7000);
    };
    window.addEventListener(EVENTO, aggiungi);
    return () => window.removeEventListener(EVENTO, aggiungi);
  }, []);
  return (
    <div className="toast" role="status">
      {voci.map((v) => (
        <div key={v.id} className={v.ok ? "" : "ko"}>
          <span>
            {v.testo}
            {v.link && (
              <>
                {" "}
                <Link href={v.link.href}>{v.link.testo}</Link>
              </>
            )}
          </span>
        </div>
      ))}
    </div>
  );
}
