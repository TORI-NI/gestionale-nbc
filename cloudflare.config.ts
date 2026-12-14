import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig(({ mode }) => ({
  accountId: "e0c67b3b54a66a7b0d0ebf23e1d97485",
  worker: defineWorker({
    name: "gestionale-nbc",
    domains: ["gestionaletorinidemo.deadmedia.store"],
    // Il vecchio indirizzo resta acceso solo per rimandare a quello nuovo: vedi proxy.ts
    workersDev: true,
    previewUrls: false,
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-14",
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    observability: { enabled: true },
    // Il Worker gira vicino al database: ogni pagina fa più query, quindi conta quella distanza.
    placement: { region: "aws:eu-central-1" },
    env: {
      ASSETS: bindings.assets(),
      // In locale i valori arrivano da .env.local; online sono segreti del Worker.
      NEON_AUTH_BASE_URL: bindings.secret(),
      NEON_AUTH_COOKIE_SECRET: bindings.secret(),
      NEON_AUTH_SERVIZIO_EMAIL: bindings.secret(),
      NEON_AUTH_SERVIZIO_PASSWORD: bindings.secret(),
      // Online il database passa da Hyperdrive (cache delle query spenta); in locale si va diretti su Neon.
      ...(mode === "development"
        ? { DATABASE_URL: bindings.secret() }
        : { HYPERDRIVE: bindings.hyperdrive({ id: "981d3214e37d4f3c8dfaff5a2d7d0ed6" }) }),
    },
  }),
}));
