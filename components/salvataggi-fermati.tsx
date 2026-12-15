import { and, desc, eq, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import Link from "next/link";
import { db } from "@/db";
import { salvataggiFermati, staff } from "@/db/schema";
import { istante } from "@/lib/formato";
import { puoGestireSalvataggi } from "@/lib/salvataggi";
import type { Persona } from "@/lib/sessione";
import { impostaDelegaSalvataggi, rispondiSalvataggio } from "@/server/salvataggi";
import { FinestraModulo, Pulsante } from "./azioni";
import { Campo, Tag } from "./ui";

const primo = alias(staff, "primo");
const secondo = alias(staff, "secondo");
const gestore = alias(staff, "gestore");

/** #62: salvataggi fermati perché la scheda era cambiata; prima quelli da gestire. */
export async function SalvataggiFermati({ io }: { io: Persona }) {
  const elenco = await db()
    .select({ f: salvataggiFermati, primo: primo.nome, secondo: secondo.nome, gestore: gestore.nome })
    .from(salvataggiFermati)
    .leftJoin(primo, eq(primo.id, salvataggiFermati.primoId))
    .innerJoin(secondo, eq(secondo.id, salvataggiFermati.secondoId))
    .leftJoin(gestore, eq(gestore.id, salvataggiFermati.gestitoDaId))
    .orderBy(sql`${salvataggiFermati.gestitoIl} is not null`, desc(salvataggiFermati.creatoIl))
    .limit(20);
  const amministrazione = io.ruolo === "ceo" ? await db().select().from(staff).where(and(eq(staff.ruolo, "amm"), eq(staff.attivo, true))).orderBy(staff.nome) : [];
  if (!elenco.length && !amministrazione.length) return null;
  const rispondi = puoGestireSalvataggi(io);

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h2>Salvataggi fermati</h2>
      {elenco.length === 0 && <div className="small mut">Nessun salvataggio fermato.</div>}
      {elenco.map(({ f, ...chi }) => (
        <div key={f.id} id={`salvataggio-${f.id}`} className="chk">
          <span style={{ flex: 1 }}>
            <Link href={f.href}>{f.scheda}</Link>: <b>{chi.primo ?? "un'altra persona"}</b> aveva salvato ({istante(f.primoIl)}), <b>{chi.secondo}</b> è stato fermato ({istante(f.creatoIl)})
            {f.campi && ` mentre cambiava ${f.campi.replaceAll(",", ", ")}`}.
            {f.gestitoIl && (
              <div className="small mut">
                Gestito da {chi.gestore} ({istante(f.gestitoIl)}): {f.risposta}
              </div>
            )}
          </span>
          {f.gestitoIl ? (
            <Tag colore="grn">Gestito</Tag>
          ) : rispondi ? (
            <FinestraModulo titolo={`Rispondi · ${f.scheda}`} bottone="Rispondi" classe="btn sm pri" azione={rispondiSalvataggio} dati={{ id: f.id }} invia="Invia e segna gestito">
              <p className="small mut nota">La risposta arriva come notifica a {chi.primo ?? "chi ha salvato prima"} e a {chi.secondo}; l&apos;avviso risulta gestito per tutti.</p>
              <Campo etichetta="Risposta *">
                <textarea className="in" name="risposta" required maxLength={1000} rows={3} placeholder="Es. Ho tenuto il telefono nuovo; Verdi, reinserisci l'indirizzo." />
              </Campo>
            </FinestraModulo>
          ) : (
            <Tag colore="amb">In attesa di risposta</Tag>
          )}
        </div>
      ))}
      {amministrazione.length > 0 && (
        <div className="row small" style={{ marginTop: 10, gap: 6 }}>
          <span className="mut">Delega a rispondere:</span>
          {amministrazione.map((p) => (
            <Pulsante key={p.id} azione={impostaDelegaSalvataggi} dati={{ id: p.id, delega: !p.delegaSalvataggi }} classe={`btn sm ${p.delegaSalvataggi ? "ok" : ""}`}>
              {p.delegaSalvataggi ? `✓ ${p.nome} · togli` : `Dai a ${p.nome}`}
            </Pulsante>
          ))}
        </div>
      )}
    </div>
  );
}
