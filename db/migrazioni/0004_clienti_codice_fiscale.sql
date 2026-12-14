ALTER TABLE "clienti" ADD COLUMN "codice_fiscale" text DEFAULT '' NOT NULL;--> statement-breakpoint
-- Dati esistenti nello stesso formato che usa l'app: maiuscolo, senza spazi, punti, trattini, barre e prefisso IT.
UPDATE "clienti" SET "piva" = upper(regexp_replace("piva", '[[:space:]./-]', '', 'g'));--> statement-breakpoint
UPDATE "clienti" SET "piva" = substr("piva", 3) WHERE "piva" ~ '^IT[0-9]{11}$';--> statement-breakpoint
-- Il vecchio campo era «Partita IVA / CF»: i codici fiscali di persona (16 caratteri) passano nel campo nuovo.
UPDATE "clienti" SET "codice_fiscale" = "piva", "piva" = '' WHERE "piva" ~ '^[A-Z0-9]{16}$';--> statement-breakpoint
CREATE UNIQUE INDEX "clienti_piva_unica" ON "clienti" USING btree ("piva") WHERE "clienti"."piva" <> '';--> statement-breakpoint
CREATE UNIQUE INDEX "clienti_codice_fiscale_unico" ON "clienti" USING btree ("codice_fiscale") WHERE "clienti"."codice_fiscale" <> '';