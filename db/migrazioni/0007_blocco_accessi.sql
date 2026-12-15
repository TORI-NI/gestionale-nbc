CREATE TYPE "public"."esito_accesso" AS ENUM('Accesso', 'Uscita', 'Sessione scaduta', 'Password errata', 'Rifiutato: account bloccato', 'Blocco temporaneo', 'Blocco permanente', 'Richiesta sblocco', 'Sblocco');--> statement-breakpoint
CREATE TABLE "blocchi_accesso" (
	"email" text PRIMARY KEY NOT NULL,
	"tentativi_falliti" integer DEFAULT 0 NOT NULL,
	"bloccato_fino_a" timestamp with time zone,
	"bloccato_permanente" boolean DEFAULT false NOT NULL,
	"bloccato_il" timestamp with time zone,
	"sblocco_richiesto_il" timestamp with time zone,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "registro_accessi" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "registro_accessi_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"email" text NOT NULL,
	"staff_id" integer,
	"esito" "esito_accesso" NOT NULL,
	"nota" text DEFAULT '' NOT NULL,
	"ip" text DEFAULT '' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "registro_accessi" ADD CONSTRAINT "registro_accessi_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "registro_accessi_creato_il_id_index" ON "registro_accessi" USING btree ("creato_il","id");--> statement-breakpoint
CREATE INDEX "registro_accessi_email_creato_il_index" ON "registro_accessi" USING btree ("email","creato_il");