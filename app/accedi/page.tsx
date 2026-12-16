import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AccessoDemo, ModuloAccesso } from "@/components/accesso";
import { Arte } from "@/components/arte";
import { db } from "@/db";
import { sessioneInattiva } from "@/lib/attivita";
import { leggiAccountDemo, ruoliDemo } from "@/lib/demo";
import { auth } from "@/lib/auth";
import { trovaPersona } from "@/lib/sessione";
import { esci } from "@/server/accesso";

export const metadata: Metadata = { title: "Accedi" };

export default async function Pagina({ searchParams }: { searchParams: Promise<{ scaduta?: string }> }) {
  const { data } = await auth().getSession();
  // sessione ancora presente ma ferma da più di 20 minuti (#63): si rientra con la password
  const inattiva = data?.user ? await sessioneInattiva(data.user.id) : false;
  const persona = data?.user && !inattiva ? await trovaPersona(db()) : null;
  if (persona) redirect("/");
  const scaduta = inattiva || (await searchParams).scaduta === "1";

  return (
    <div className="login">
      <div className="brand">
        <div className="logo" style={{ padding: 0 }}>
          <i>GT</i>
          <div>
            GestionaleToriniDemo<small>Gestionale Web</small>
          </div>
        </div>
        <div>
          <h1>Semplice per chi lavora, completo per chi decide.</h1>
          <p>Dai setup custom alle periferiche: preventivi, officina, magazzino, HR e documenti aziendali in un’unica web app.</p>
        </div>
        <div style={{ width: "min(380px,90%)", opacity: 0.9 }}>
          <Arte />
        </div>
        <div className="small" style={{ color: "#a8c3e0" }}>
          Area riservata al personale
        </div>
      </div>
      <main className="form">
        <div className="box">
          <h1 style={{ marginBottom: 6 }}>Accedi al gestionale</h1>
          {data?.user && !inattiva ? (
            <>
              <p className="alert a-red">L&apos;account {data.user.email} non è abilitato. Rivolgiti all&apos;Amministrazione.</p>
              <form action={esci}>
                <button type="submit" className="btn">
                  Usa un altro account
                </button>
              </form>
            </>
          ) : (
            <>
              {scaduta && (
                <p className="alert a-amb" role="status">
                  Sessione chiusa dopo 20 minuti di inattività. Accedi di nuovo per continuare.
                </p>
              )}
              <AccessoDemo ruoli={ruoliDemo(leggiAccountDemo(process.env.DEMO_ACCOUNT))} />
              <p className="mut small" style={{ margin: "0 0 16px" }}>
                Account e password li rilascia l&apos;Amministrazione.
              </p>
              <ModuloAccesso />
            </>
          )}
        </div>
      </main>
    </div>
  );
}
