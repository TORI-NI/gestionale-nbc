"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { cambiaTema } from "@/server/accesso";
import { type Trovato, cerca, segnaNotificheLette } from "@/server/aziendale";
import { Finestra, useChiudi } from "./azioni";
import { coloreGruppo } from "@/lib/menu";
import { Icona, type NomeIcona } from "./icona";
import { Link } from "./link";

export type VoceMenu = { href: string; nome: string; icona: NomeIcona; sezione: string; conta: number };

const attiva = (percorso: string, href: string) => (href === "/" ? percorso === "/" : percorso === href || percorso.startsWith(href + "/"));

const Voce = ({ v, corta, onClick }: { v: VoceMenu; corta?: boolean; onClick?: () => void }) => {
  const on = attiva(usePathname(), v.href);
  return (
    <Link href={v.href} className={`voce ${coloreGruppo(v.sezione)} ${on ? "on" : ""}`} aria-current={on ? "page" : undefined} onClick={onClick}>
      <Icona nome={v.icona} />
      <span>{corta ? v.nome.split(" ")[0] : v.nome}</span>
      {!corta && v.conta > 0 && <span className="cnt">{v.conta}</span>}
    </Link>
  );
};

export function MenuLaterale({ voci }: { voci: VoceMenu[] }) {
  return voci.map((v, i) => (
    <div key={v.href}>
      {v.sezione && v.sezione !== voci[i - 1]?.sezione && <div className={`sec ${coloreGruppo(v.sezione)}`}>{v.sezione}</div>}
      <Voce v={v} />
    </div>
  ));
}

function VociAltro({ voci }: { voci: VoceMenu[] }) {
  const chiudi = useChiudi();
  return (
    <div className="mdb grid g2">
      {voci.map((v) => (
        <Link key={v.href} className="btn" style={{ justifyContent: "flex-start", height: 44 }} href={v.href} onClick={chiudi}>
          <Icona nome={v.icona} />
          {v.nome}
          {v.conta > 0 && <span className="tag t-amb">{v.conta}</span>}
        </Link>
      ))}
    </div>
  );
}

export function MenuTelefono({ voci }: { voci: VoceMenu[] }) {
  return (
    <nav className="bnav" aria-label="Menu rapido">
      {voci.slice(0, 4).map((v) => (
        <Voce key={v.href} v={v} corta />
      ))}
      <Finestra titolo="Menu" bottone={<span>Altro</span>} icona="menu" classe="voce">
        <VociAltro voci={voci} />
      </Finestra>
    </nav>
  );
}

export function BottoneTema() {
  const [, avvia] = useTransition();
  const cambia = () => {
    const html = document.documentElement;
    const nuovo = html.dataset.theme === "dark" ? "light" : "dark";
    html.dataset.theme = nuovo; // subito, senza aspettare il server
    avvia(() => cambiaTema(nuovo));
  };
  return (
    <button type="button" className="btn icn" onClick={cambia} aria-label="Cambia tema chiaro o scuro" title="Tema chiaro/scuro">
      <Icona nome="moon" />
    </button>
  );
}

/* ---------- Notifiche ---------- */

export type Notifica = { id: number; testo: string; href: string; quando: string; nuova: boolean };

function ElencoNotifiche({ notifiche }: { notifiche: Notifica[] }) {
  const chiudi = useChiudi();
  return (
    <div className="mdb">
      {notifiche.length === 0 && <div className="empty">Nessuna notifica.</div>}
      {notifiche.map((n) => (
        <div key={n.id} className="chk">
          <span style={{ flex: 1 }}>
            {n.testo} <span className="small mut">· {n.quando}</span>
          </span>
          <Link className="btn sm" href={n.href} onClick={chiudi}>
            Apri
          </Link>
        </div>
      ))}
    </div>
  );
}

export function Campanella({ notifiche }: { notifiche: Notifica[] }) {
  const nuove = notifiche.filter((n) => n.nuova).length;
  return (
    <Finestra
      titolo="Notifiche"
      nomeAccessibile={nuove ? `Notifiche, ${nuove} da leggere` : "Notifiche"}
      classe="btn bell icn"
      icona="bell"
      bottone={nuove > 0 && <b>{nuove}</b>}
      allApertura={() => nuove > 0 && void segnaNotificheLette(new FormData())}
    >
      <ElencoNotifiche notifiche={notifiche} />
    </Finestra>
  );
}

/* ---------- Ricerca rapida ---------- */

function Risultati() {
  const router = useRouter();
  const chiudi = useChiudi();
  const [domanda, setDomanda] = useState("");
  const [trovati, setTrovati] = useState<Trovato[]>([]);
  const [scelto, setScelto] = useState(0);
  const [inCorso, avvia] = useTransition();
  const breve = domanda.trim().length < 2;

  useEffect(() => {
    if (breve) return setTrovati([]);
    let attuale = true;
    const t = setTimeout(
      () =>
        avvia(async () => {
          const r = await cerca(domanda).catch(() => []);
          if (!attuale) return; // è già partita una ricerca più recente
          setTrovati(r);
          setScelto(0);
        }),
      200,
    );
    return () => {
      attuale = false;
      clearTimeout(t);
    };
  }, [domanda, breve]);

  const apri = (t?: Trovato) => {
    if (!t) return;
    chiudi();
    router.push(t.href);
  };

  return (
    <div className="pal">
      <input
        autoFocus
        aria-label="Cerca"
        placeholder="Cerca cliente, trattativa, preventivo, ordine, DDT, articolo…"
        autoComplete="off"
        value={domanda}
        onChange={(e) => setDomanda(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") apri(trovati[scelto]);
          if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
          e.preventDefault();
          setScelto((s) => Math.min(Math.max(0, s + (e.key === "ArrowDown" ? 1 : -1)), Math.max(0, trovati.length - 1)));
        }}
      />
      {trovati.map((t, i) => (
        <Link key={t.tipo + t.href + t.testo} href={t.href} className={`it ${i === scelto ? "sel" : ""}`} onClick={chiudi}>
          <span className="tag t-blu">{t.tipo}</span>
          <b>{t.testo}</b>
        </Link>
      ))}
      {trovati.length === 0 && <div className="empty">{breve ? "Scrivi almeno due lettere." : inCorso ? "Cerco…" : "Nessun risultato."}</div>}
    </div>
  );
}

export function Ricerca() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scorciatoia = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "k") return;
      e.preventDefault();
      if (!document.querySelector("dialog[open]")) ref.current?.querySelector("button")?.click();
    };
    document.addEventListener("keydown", scorciatoia);
    return () => document.removeEventListener("keydown", scorciatoia);
  }, []);
  return (
    <div ref={ref} style={{ display: "contents" }}>
      <Finestra
        titolo="Ricerca rapida"
        classe="search"
        icona="search"
        bottone={
          <>
            Cerca cliente, preventivo, ordine… <kbd>⌘K</kbd>
          </>
        }
      >
        <Risultati />
      </Finestra>
    </div>
  );
}
