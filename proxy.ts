import { type NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";

const INDIRIZZO = "gestionaletorinidemo.deadmedia.store";
const VECCHIO_INDIRIZZO = "gestionale-nbc.dedalit.workers.dev";

// Primo filtro: rinnova la sessione e manda all'accesso chi non ce l'ha.
// Ruoli e permessi si controllano comunque in ogni pagina e in ogni azione.
export default function proxy(richiesta: NextRequest) {
  const { protocol, hostname, pathname, search } = richiesta.nextUrl;
  // Sul dominio personalizzato Cloudflare accetta anche http: la password non deve mai viaggiare in chiaro.
  if (hostname === VECCHIO_INDIRIZZO || (hostname === INDIRIZZO && protocol === "http:")) {
    return NextResponse.redirect(`https://${INDIRIZZO}${pathname}${search}`, 308);
  }
  return auth().middleware({ loginUrl: "/accedi", publicRoutes: ["/accedi"] })(richiesta);
}

export const config = {
  matcher: ["/((?!_next/|favicon\\.ico|icon\\.svg).*)"],
};
