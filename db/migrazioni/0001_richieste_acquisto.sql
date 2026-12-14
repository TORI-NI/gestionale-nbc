CREATE TYPE "public"."stato_acquisto" AS ENUM('In attesa', 'Approvata', 'Ordinata', 'Arrivata', 'Rifiutata');--> statement-breakpoint
CREATE TABLE "richieste_acquisto" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "richieste_acquisto_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"codice" text NOT NULL,
	"articolo_codice" text NOT NULL,
	"qty" integer NOT NULL,
	"nota" text DEFAULT '' NOT NULL,
	"stato" "stato_acquisto" DEFAULT 'In attesa' NOT NULL,
	"richiedente_id" integer NOT NULL,
	"deciso_da_id" integer,
	"motivo" text DEFAULT '' NOT NULL,
	"qty_arrivata" integer,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"aggiornato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "richieste_acquisto_codice_unique" UNIQUE("codice"),
	CONSTRAINT "richieste_acquisto_qty_positiva" CHECK ("richieste_acquisto"."qty" > 0),
	CONSTRAINT "richieste_acquisto_arrivo_positivo" CHECK ("richieste_acquisto"."qty_arrivata" is null or "richieste_acquisto"."qty_arrivata" > 0)
);
--> statement-breakpoint
ALTER TABLE "richieste_acquisto" ADD CONSTRAINT "richieste_acquisto_articolo_codice_articoli_codice_fk" FOREIGN KEY ("articolo_codice") REFERENCES "public"."articoli"("codice") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_acquisto" ADD CONSTRAINT "richieste_acquisto_richiedente_id_staff_id_fk" FOREIGN KEY ("richiedente_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_acquisto" ADD CONSTRAINT "richieste_acquisto_deciso_da_id_staff_id_fk" FOREIGN KEY ("deciso_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "richieste_acquisto_stato_index" ON "richieste_acquisto" USING btree ("stato");