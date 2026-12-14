import { and, asc, count, desc, eq, gte, lt, lte } from "drizzle-orm";
import type { Metadata } from "next";
import { Pulsante } from "@/components/azioni";
import { CaricaBusta } from "@/components/hr";
import { Icona } from "@/components/icona";
import { Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { commercialistaLog, ddt, permessi, staff } from "@/db/schema";
import { confiniMese, giorno, mese, oggi } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";
import { registraInvio } from "@/server/aziendale";

export const metadata: Metadata = { title: "Commercialista esterno" };

export default async function Commercialista() {
  await richiediPersona("/commercialista");
  const corrente = oggi().slice(0, 7);
  const { inizio, fine } = confiniMese(corrente);
  const [persone, [{ assenze }], [{ bolle }], registro] = await Promise.all([
    db().select({ id: staff.id, nome: staff.nome }).from(staff).where(eq(staff.attivo, true)).orderBy(asc(staff.id)),
    db().select({ assenze: count() }).from(permessi).where(and(eq(permessi.stato, "Approvato"), lt(permessi.dal, fine), gte(permessi.al, inizio))),
    db().select({ bolle: count() }).from(ddt).where(and(gte(ddt.data, inizio), lt(ddt.data, fine))),
    db().select().from(commercialistaLog).where(lte(commercialistaLog.data, oggi())).orderBy(desc(commercialistaLog.data), desc(commercialistaLog.id)),
  ]);
  return (
    <>
      <Testata briciole="Amministrazione › Commercialista esterno" titolo="Area Commercialista Esterno">
        <a className="btn" href={`/commercialista/pacchetto?mese=${corrente}&formato=json`}>
          <Icona nome="dl" /> Pacchetto .JSON
        </a>
        <a className="btn pri" href={`/commercialista/pacchetto?mese=${corrente}&formato=csv`}>
          <Icona nome="dl" /> Permessi e ferie .CSV
        </a>
      </Testata>
      <div className="alert a-blu">
        <span>
          <b>Come funziona:</b> l&apos;Amministrazione scarica presenze e permessi del mese, li manda allo studio e carica i cedolini ricevuti, che finiscono nel profilo privato di ogni dipendente.
        </span>
      </div>
      <div className="grid g2">
        <div className="card">
          <h2>Dati pronti per il mese corrente ({mese(corrente)})</h2>
          <div className="chk">
            Dipendenti attivi in anagrafica: <span className="sp" />
            <b>{persone.length}</b>
          </div>
          <div className="chk">
            Permessi / Ferie approvati nel periodo: <span className="sp" />
            <b>{assenze}</b>
          </div>
          <div className="chk">
            DDT emessi nel periodo: <span className="sp" />
            <b>{bolle}</b>
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <Pulsante azione={registraInvio} classe="btn ok">
              Registra invio al Commercialista
            </Pulsante>
            <CaricaBusta persone={persone} bottone="Importa cedolini ricevuti" />
          </div>
        </div>
        <div className="card">
          <h2>Registro scambi con lo Studio Commercialista</h2>
          <div className="tl small">
            {registro.map((l) => (
              <div key={l.id}>
                <Tag colore={l.direzione === "Inviato" ? "blu" : "grn"}>{l.direzione}</Tag> {l.oggetto}
                <small>{giorno(l.data)}</small>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
