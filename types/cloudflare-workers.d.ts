/**
 * Tipi minimi del modulo `cloudflare:workers`, che esiste solo nel runtime di Cloudflare.
 * Senza questa dichiarazione `npm run typecheck` fallisce su db/index.ts.
 * Descrive solo i binding che il progetto usa davvero: se se ne aggiunge uno, va aggiunto qui.
 */
declare module "cloudflare:workers" {
  export const env: {
    /** Hyperdrive verso Neon; in locale manca e si usa DATABASE_URL. */
    HYPERDRIVE?: { connectionString: string };
  };
}
