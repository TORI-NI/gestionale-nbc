ALTER TABLE "clienti" ADD COLUMN "codice_fiscale" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "mancante_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "mancante_da_id" integer;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "mancante_motivo" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "mancante_qty" integer;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "mancante_nota" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "arrivo_previsto" date;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD CONSTRAINT "ordine_righe_mancante_da_id_staff_id_fk" FOREIGN KEY ("mancante_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
-- Dati esistenti nello stesso formato che usa l'app: maiuscolo, senza spazi, punti, trattini, barre e prefisso IT.
UPDATE "clienti" SET "piva" = upper(regexp_replace("piva", '[[:space:]./-]', '', 'g'));--> statement-breakpoint
UPDATE "clienti" SET "piva" = substr("piva", 3) WHERE "piva" ~ '^IT[0-9]{11}$';--> statement-breakpoint
-- Il vecchio campo era «Partita IVA / CF»: i codici fiscali di persona (16 caratteri) passano nel campo nuovo.
UPDATE "clienti" SET "codice_fiscale" = "piva", "piva" = '' WHERE "piva" ~ '^[A-Z0-9]{16}$';--> statement-breakpoint
CREATE UNIQUE INDEX "clienti_piva_unica" ON "clienti" USING btree ("piva") WHERE "clienti"."piva" <> '';--> statement-breakpoint
CREATE UNIQUE INDEX "clienti_codice_fiscale_unico" ON "clienti" USING btree ("codice_fiscale") WHERE "clienti"."codice_fiscale" <> '';--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD CONSTRAINT "ordine_righe_mancante_qty_positiva" CHECK ("ordine_righe"."mancante_qty" is null or "ordine_righe"."mancante_qty" > 0);