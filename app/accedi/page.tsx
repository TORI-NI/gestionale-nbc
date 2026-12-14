import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ModuloAccesso } from "@/components/accesso";
import { Arte } from "@/components/arte";
import { db } from "@/db";
import { auth } from "@/lib/auth";
import { trovaPersona } from "@/lib/sessione";
import { esci } from "@/server/accesso";

export const metadata: Metadata = { title: "Accedi" };

export default async function Pagina() {
  const { data } = await auth().getSession();
  const persona = data?.user ? await trovaPersona(db()) : null;
  if (persona) redirect("/");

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
          {data?.user ? (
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
