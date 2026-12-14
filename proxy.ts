import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";

// Primo filtro: rinnova la sessione e manda all'accesso chi non ce l'ha.
// Ruoli e permessi si controllano comunque in ogni pagina e in ogni azione.
export default function proxy(richiesta: NextRequest) {
  return auth().middleware({ loginUrl: "/accedi", publicRoutes: ["/accedi"] })(richiesta);
}

export const config = {
  matcher: ["/((?!_next/|favicon\\.ico|icon\\.svg).*)"],
};
