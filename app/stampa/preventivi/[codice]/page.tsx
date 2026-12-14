import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BottoneStampa } from "@/components/stampa";
import { db } from "@/db";
import { preventivi, preventivoRighe } from "@/db/schema";
import { AZIENDA, subtotale, totali } from "@/lib/dominio";
import { euro, giorno, isoData } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";

type Props = { params: Promise<{ codice: string }> };

// Il titolo della pagina è il nome proposto per il PDF.
export const generateMetadata = async ({ params }: Props): Promise<Metadata> => ({ title: { absolute: (await params).codice } });

export default async function StampaPreventivo({ params }: Props) {
  await richiediPersona("/preventivi");
  const p = await db().query.preventivi.findFirst({ where: eq(preventivi.codice, (await params).codice), with: { cliente: true, righe: { orderBy: asc(preventivoRighe.id) } } });
  if (!p) notFound();
  const t = totali(p.righe);
  return (
    <main className="foglio">
      <BottoneStampa />
      <div className="ddt">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: 14 }}>
          <div>
            <h2>
              PREVENTIVO {p.codice} (v{p.versione})
            </h2>
            <div className="small">
              {p.titolo} · {giorno(isoData(p.creatoIl))}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <b>{AZIENDA.nome}</b>
            <div className="small">
              {AZIENDA.indirizzo} · P.IVA {AZIENDA.piva}
            </div>
          </div>
        </div>
        <div className="bx" style={{ marginBottom: 12 }}>
          Spett.le Cliente
          <br />
          <b>{p.cliente.nome}</b> · {p.cliente.indirizzo} · {p.cliente.email}
        </div>
        <table>
          <thead>
            <tr>
              <th>Articolo / Servizio</th>
              <th className="n">Q.tà</th>
              <th className="n">Unit.</th>
              <th className="n">Sc.%</th>
              <th className="n">Importo</th>
            </tr>
          </thead>
          <tbody>
            {p.righe.map((r) => (
              <tr key={r.id}>
                <td>{r.descrizione}</td>
                <td className="n">{r.qty}</td>
                <td className="n">{euro(r.prezzo)}</td>
                <td className="n">{r.sconto}%</td>
                <td className="n">{euro(subtotale(r))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div style={{ textAlign: "right", marginTop: 14, fontSize: 14 }}>
          Imponibile: <b>{euro(t.netto)}</b> · IVA 22%: <b>{euro(t.iva)}</b>
          <br />
          <span style={{ fontSize: 18 }}>
            Totale: <b>{euro(t.totale)}</b>
          </span>
        </div>
      </div>
    </main>
  );
}
