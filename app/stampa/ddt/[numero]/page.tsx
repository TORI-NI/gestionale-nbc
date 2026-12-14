import { asc, eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BottoneStampa } from "@/components/stampa";
import { db } from "@/db";
import { ddt, ddtRighe } from "@/db/schema";
import { AZIENDA } from "@/lib/dominio";
import { giorno } from "@/lib/formato";
import { richiediPersona } from "@/lib/sessione";

type Props = { params: Promise<{ numero: string }> };

export const generateMetadata = async ({ params }: Props): Promise<Metadata> => ({ title: { absolute: (await params).numero } });

export default async function StampaDdt({ params }: Props) {
  await richiediPersona("/inventario");
  const d = await db().query.ddt.findFirst({ where: eq(ddt.numero, (await params).numero), with: { righe: { orderBy: asc(ddtRighe.id) } } });
  if (!d) notFound();
  return (
    <main className="foglio">
      <BottoneStampa />
      <div className="ddt">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start", marginBottom: 14 }}>
          <div>
            <h2>DOCUMENTO DI TRASPORTO (D.P.R. 472/96)</h2>
            <div className="small">
              N. <b>{d.numero}</b> del <b>{giorno(d.data)}</b>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <b>{AZIENDA.nome}</b>
            <div className="small">
              {AZIENDA.indirizzo} · P.IVA {AZIENDA.piva}
            </div>
          </div>
        </div>
        <div className="grid g2" style={{ marginBottom: 12 }}>
          <div className="bx">
            Destinatario
            <br />
            <b>{d.destinatario}</b>
            <br />
            {d.indirizzo}
          </div>
          <div className="bx">
            Trasporto &amp; Vettore
            <br />
            Causale: <b>{d.causale}</b>
            <br />
            Corriere: <b>{d.corriere ?? "—"}</b> · Tracking: {d.tracking || "—"}
            <br />
            Colli: {d.colli} · Peso: {d.peso} kg
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th>Descrizione beni</th>
              <th className="n">Quantità</th>
            </tr>
          </thead>
          <tbody>
            {d.righe.map((r) => (
              <tr key={r.id}>
                <td>{r.descrizione}</td>
                <td className="n">{r.qty}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="grid g2" style={{ marginTop: 20 }}>
          <div className="bx">
            Firma conducente
            <br />
            <br />
            ______________________
          </div>
          <div className="bx">
            Firma destinatario
            <br />
            <br />
            ______________________
          </div>
        </div>
      </div>
    </main>
  );
}
