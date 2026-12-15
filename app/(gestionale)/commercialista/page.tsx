import { and, asc, count, desc, eq, gte, lt, lte } from "drizzle-orm";
import type { Metadata } from "next";
import { Pulsante } from "@/components/azioni";
import { CaricaBusta } from "@/components/hr";
import { ScaricaPacchetto } from "@/components/pacchetto";
import { Tag, Testata } from "@/components/ui";
import { db } from "@/db";
import { commercialistaLog, ddt, ordini, permessi, preventivi, staff } from "@/db/schema";
import { confiniMese, giorno, mese, oggi } from "@/lib/formato";
import { inizioGiornoRoma } from "@/lib/giorni-roma";
import { richiediPersona } from "@/lib/sessione";
import { registraInvio } from "@/server/aziendale";

export const metadata: Metadata = { title: "Commercialista esterno" };

export default async function Commercialista() {
  await richiediPersona("/commercialista");
  const corrente = oggi().slice(0, 7);
  const { inizio, fine } = confiniMese(corrente);
  const [persone, [{ assenze }], [{ bolle }], [{ vendite }], registro] = await Promise.all([
    db().select({ id: staff.id, nome: staff.nome }).from(staff).where(eq(staff.attivo, true)).orderBy(asc(staff.id)),
    db().select({ assenze: count() }).from(permessi).where(and(eq(permessi.stato, "Approvato"), lt(permessi.dal, fine), gte(permessi.al, inizio))),
    db().select({ bolle: count() }).from(ddt).where(and(gte(ddt.data, inizio), lt(ddt.data, fine))),
    db()
      .select({ vendite: count() })
      .from(preventivi)
      .innerJoin(ordini, eq(ordini.preventivoId, preventivi.id))
      .where(and(eq(preventivi.stato, "Accettato"), gte(ordini.creatoIl, inizioGiornoRoma(inizio)), lt(ordini.creatoIl, inizioGiornoRoma(fine)))),
    db().select().from(commercialistaLog).where(lte(commercialistaLog.data, oggi())).orderBy(desc(commercialistaLog.data), desc(commercialistaLog.id)),
  ]);
  return (
    <>
      <Testata briciole="Amministrazione › Commercialista esterno" titolo="Area Commercialista Esterno">
        <ScaricaPacchetto mese={corrente} />
      </Testata>
      <div className="alert a-blu">
        <span>
          <b>Come funziona:</b> l&apos;Amministrazione scarica preventivi accettati, presenze e permessi del mese, li manda allo studio e carica i cedolini ricevuti, che finiscono nel profilo privato di ogni dipendente.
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
            Preventivi accettati nel periodo: <span className="sp" />
            <b>{vendite}</b>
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
