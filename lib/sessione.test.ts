import { createRequestContext, runWithRequestContext } from "vinext/shims/unified-request-context";
import { beforeEach, describe, expect, it, vi } from "vitest";

const prova = vi.hoisted(() => ({ utente: null as string | null, letture: 0 }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: (dove: string) => {
    throw new Error(`vai a ${dove}`);
  },
}));
vi.mock("./attivita", () => ({ sessioneInattiva: async () => false }));
vi.mock("./auth", () => ({
  leggiSessione: () => (prova.utente === "interrotto" ? new Promise(() => {}) : Promise.resolve(prova.utente && { user: { id: prova.utente } })),
}));
vi.mock("@/db", () => ({
  db: () => ({
    select: () => ({
      from: () => ({
        where: async () => {
          prova.letture++;
          return [{ nome: prova.utente, ruolo: prova.utente }];
        },
      }),
    }),
  }),
}));
const { richiediPersona } = await import("./sessione");

const inUnaRichiesta = <T,>(utente: string | null, fn: () => Promise<T>) => {
  prova.utente = utente;
  return runWithRequestContext(createRequestContext(), fn);
};

beforeEach(() => {
  prova.letture = 0;
});

describe("chi sta facendo la richiesta", () => {
  it("si legge una volta sola, anche se lo chiedono in più punti della pagina", async () => {
    await inUnaRichiesta("ceo", () => Promise.all([richiediPersona(), richiediPersona("/approvazioni"), richiediPersona()]));
    expect(prova.letture).toBe(1);
  });

  it("non passa da una richiesta all'altra, nemmeno se la prima si è interrotta a metà", async () => {
    // come quando Cloudflare ferma una richiesta: la sua lettura resta in sospeso per sempre
    void inUnaRichiesta("interrotto", () => richiediPersona());
    expect((await inUnaRichiesta("tec", () => richiediPersona())).ruolo).toBe("tec");
    await expect(inUnaRichiesta("tec", () => richiediPersona("/analisi"))).rejects.toThrow("vai a /");
    await expect(inUnaRichiesta(null, () => richiediPersona())).rejects.toThrow("vai a /accedi");
  });
});
