CREATE TABLE "modelli_preventivo" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "modelli_preventivo_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"nome" text NOT NULL,
	"descrizione" text DEFAULT '' NOT NULL,
	"creato_da" integer NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "modelli_preventivo_nome_unique" UNIQUE("nome")
);
--> statement-breakpoint
CREATE TABLE "modello_righe" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "modello_righe_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"modello_id" integer NOT NULL,
	"articolo_codice" text NOT NULL,
	"qty" integer NOT NULL,
	"sconto" numeric(5, 2) DEFAULT 0 NOT NULL,
	CONSTRAINT "modello_righe_qty" CHECK ("modello_righe"."qty" >= 1),
	CONSTRAINT "modello_righe_sconto" CHECK ("modello_righe"."sconto" between 0 and 100)
);
--> statement-breakpoint
ALTER TABLE "modelli_preventivo" ADD CONSTRAINT "modelli_preventivo_creato_da_staff_id_fk" FOREIGN KEY ("creato_da") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modello_righe" ADD CONSTRAINT "modello_righe_modello_id_modelli_preventivo_id_fk" FOREIGN KEY ("modello_id") REFERENCES "public"."modelli_preventivo"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modello_righe" ADD CONSTRAINT "modello_righe_articolo_codice_articoli_codice_fk" FOREIGN KEY ("articolo_codice") REFERENCES "public"."articoli"("codice") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "modello_righe_modello_id_articolo_codice_index" ON "modello_righe" USING btree ("modello_id","articolo_codice");