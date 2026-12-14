CREATE TYPE "public"."priorita_alert" AS ENUM('Bassa', 'Media', 'Alta');--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "scadenza" date;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "promemoria_giorni" integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "priorita" "priorita_alert" DEFAULT 'Media' NOT NULL;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "nota_scadenza" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "avviso_scadenza" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "preventivi" ADD CONSTRAINT "preventivi_promemoria" CHECK ("preventivi"."promemoria_giorni" between 0 and 60);--> statement-breakpoint
-- Preventivi già presenti: scadenza a 15 giorni dalla creazione (come per quelli nuovi), tranne quelli già accettati.
UPDATE "preventivi" SET "scadenza" = (("creato_il" AT TIME ZONE 'Europe/Rome')::date + 15) WHERE "stato" <> 'Accettato';
