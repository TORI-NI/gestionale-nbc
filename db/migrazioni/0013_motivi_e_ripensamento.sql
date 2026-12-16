CREATE TYPE "public"."stato_eliminazione" AS ENUM('In attesa CEO', 'Programmata', 'Approvata', 'Rifiutata', 'Annullata');--> statement-breakpoint
DROP INDEX "richieste_eliminazione_una_aperta";--> statement-breakpoint
ALTER TABLE "richieste_eliminazione" ALTER COLUMN "stato" DROP DEFAULT;--> statement-breakpoint
ALTER TABLE "richieste_eliminazione" ALTER COLUMN "stato" SET DATA TYPE "public"."stato_eliminazione" USING "stato"::text::"public"."stato_eliminazione";--> statement-breakpoint
ALTER TABLE "richieste_eliminazione" ALTER COLUMN "stato" SET DEFAULT 'In attesa CEO';--> statement-breakpoint
ALTER TABLE "articoli" ADD COLUMN "archiviato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "articoli" ADD COLUMN "archiviato_da_id" integer;--> statement-breakpoint
ALTER TABLE "articoli" ADD COLUMN "motivo_archivio" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "motivo_archivio" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "eventi" ADD COLUMN "motivo_archivio" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "log_attivita" ADD COLUMN "motivo_archivio" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "motivo_archivio" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "richieste_eliminazione" ADD COLUMN "esegui_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "richieste_eliminazione" ADD COLUMN "era_archiviata" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "trattative" ADD COLUMN "motivo_archivio" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "articoli" ADD CONSTRAINT "articoli_archiviato_da_id_staff_id_fk" FOREIGN KEY ("archiviato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "richieste_eliminazione_una_aperta" ON "richieste_eliminazione" USING btree ("tipo","riferimenti") WHERE "richieste_eliminazione"."stato" in ('In attesa CEO', 'Programmata');