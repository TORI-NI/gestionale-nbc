CREATE TYPE "public"."tipo_scheda" AS ENUM('Cliente', 'Trattativa', 'Evento', 'Preventivo', 'Log', 'Articolo');--> statement-breakpoint
CREATE TABLE "richieste_eliminazione" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "richieste_eliminazione_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"tipo" "tipo_scheda" NOT NULL,
	"riferimenti" text[] NOT NULL,
	"nome" text NOT NULL,
	"href" text NOT NULL,
	"richiedente_id" integer NOT NULL,
	"motivo" text NOT NULL,
	"stato" "stato_modifica" DEFAULT 'In attesa CEO' NOT NULL,
	"deciso_da_id" integer,
	"deciso_il" timestamp with time zone,
	"commento" text DEFAULT '' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "archiviato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "archiviato_da_id" integer;--> statement-breakpoint
ALTER TABLE "eventi" ADD COLUMN "archiviato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "eventi" ADD COLUMN "archiviato_da_id" integer;--> statement-breakpoint
ALTER TABLE "log_attivita" ADD COLUMN "archiviato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "log_attivita" ADD COLUMN "archiviato_da_id" integer;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "archiviato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "archiviato_da_id" integer;--> statement-breakpoint
ALTER TABLE "trattative" ADD COLUMN "archiviato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trattative" ADD COLUMN "archiviato_da_id" integer;--> statement-breakpoint
ALTER TABLE "richieste_eliminazione" ADD CONSTRAINT "richieste_eliminazione_richiedente_id_staff_id_fk" FOREIGN KEY ("richiedente_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_eliminazione" ADD CONSTRAINT "richieste_eliminazione_deciso_da_id_staff_id_fk" FOREIGN KEY ("deciso_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "richieste_eliminazione_una_aperta" ON "richieste_eliminazione" USING btree ("tipo","riferimenti") WHERE "richieste_eliminazione"."stato" = 'In attesa CEO';--> statement-breakpoint
ALTER TABLE "clienti" ADD CONSTRAINT "clienti_archiviato_da_id_staff_id_fk" FOREIGN KEY ("archiviato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventi" ADD CONSTRAINT "eventi_archiviato_da_id_staff_id_fk" FOREIGN KEY ("archiviato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "log_attivita" ADD CONSTRAINT "log_attivita_archiviato_da_id_staff_id_fk" FOREIGN KEY ("archiviato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventivi" ADD CONSTRAINT "preventivi_archiviato_da_id_staff_id_fk" FOREIGN KEY ("archiviato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trattative" ADD CONSTRAINT "trattative_archiviato_da_id_staff_id_fk" FOREIGN KEY ("archiviato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;