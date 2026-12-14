import { defineConfig } from "@neon/config/v1";

// Servizi Neon attivi su ogni branch del progetto.
// `neon config plan` mostra le differenze, `neon deploy` le applica.
export default defineConfig({
  auth: true,
});
