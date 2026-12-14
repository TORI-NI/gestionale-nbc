CREATE TYPE "public"."corriere" AS ENUM('BRT', 'DHL', 'GLS', 'UPS', 'Ritiro in sede');--> statement-breakpoint
CREATE TYPE "public"."direzione" AS ENUM('Inviato', 'Ricevuto');--> statement-breakpoint
CREATE TYPE "public"."fase_trattativa" AS ENUM('contatto', 'valutazione', 'preventivo', 'vinta', 'persa');--> statement-breakpoint
CREATE TYPE "public"."ruolo" AS ENUM('ceo', 'comm', 'mag', 'tec', 'amm');--> statement-breakpoint
CREATE TYPE "public"."stato_modifica" AS ENUM('In attesa CEO', 'Approvata', 'Rifiutata');--> statement-breakpoint
CREATE TYPE "public"."stato_ordine" AS ENUM('Da preparare', 'Assegnato al tecnico', 'In assemblaggio', 'Test & collaudo', 'Pronto / Spedito');--> statement-breakpoint
CREATE TYPE "public"."stato_permesso" AS ENUM('In attesa', 'Approvato', 'Rifiutato');--> statement-breakpoint
CREATE TYPE "public"."stato_preventivo" AS ENUM('Bozza', 'In approvazione CEO', 'Approvato', 'Inviato', 'Accettato', 'Rifiutato');--> statement-breakpoint
CREATE TYPE "public"."tipo_articolo" AS ENUM('Componente', 'Periferica', 'Software', 'Servizio');--> statement-breakpoint
CREATE TYPE "public"."tipo_cliente" AS ENUM('Azienda', 'Privato');--> statement-breakpoint
CREATE TYPE "public"."tipo_evento" AS ENUM('Appuntamento', 'Installazione', 'Consegna', 'Amministrazione');--> statement-breakpoint
CREATE TABLE "articoli" (
	"codice" text PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"tipo" "tipo_articolo" NOT NULL,
	"costo" numeric(12, 2) NOT NULL,
	"prezzo" numeric(12, 2) NOT NULL,
	"qty" integer DEFAULT 0 NOT NULL,
	"soglia" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "articoli_qty_non_negativa" CHECK ("articoli"."qty" >= 0)
);
--> statement-breakpoint
CREATE TABLE "buste_paga" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "buste_paga_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"staff_id" integer NOT NULL,
	"mese" date NOT NULL,
	"netto" numeric(12, 2) NOT NULL,
	"file" text NOT NULL,
	"pubblicata_il" date NOT NULL,
	"letta_il" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "clienti" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "clienti_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"codice" text NOT NULL,
	"tipo" "tipo_cliente" NOT NULL,
	"nome" text NOT NULL,
	"piva" text DEFAULT '' NOT NULL,
	"sdi" text DEFAULT '' NOT NULL,
	"telefono" text DEFAULT '' NOT NULL,
	"email" text NOT NULL,
	"indirizzo" text DEFAULT '' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clienti_codice_unique" UNIQUE("codice")
);
--> statement-breakpoint
CREATE TABLE "commercialista_log" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "commercialista_log_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"data" date NOT NULL,
	"direzione" "direzione" NOT NULL,
	"oggetto" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "comunicazioni" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "comunicazioni_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"titolo" text NOT NULL,
	"testo" text NOT NULL,
	"autore_id" integer NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "comunicazioni_letture" (
	"comunicazione_id" integer NOT NULL,
	"staff_id" integer NOT NULL,
	"letta_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comunicazioni_letture_comunicazione_id_staff_id_pk" PRIMARY KEY("comunicazione_id","staff_id")
);
--> statement-breakpoint
CREATE TABLE "contatori" (
	"chiave" text PRIMARY KEY NOT NULL,
	"valore" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ddt" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ddt_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"numero" text NOT NULL,
	"data" date NOT NULL,
	"ordine_id" integer,
	"destinatario" text NOT NULL,
	"indirizzo" text NOT NULL,
	"corriere" "corriere",
	"tracking" text DEFAULT '' NOT NULL,
	"causale" text DEFAULT 'Vendita' NOT NULL,
	"colli" integer DEFAULT 1 NOT NULL,
	"peso" numeric(8, 2) DEFAULT 0 NOT NULL,
	CONSTRAINT "ddt_numero_unique" UNIQUE("numero"),
	CONSTRAINT "ddt_ordine_id_unique" UNIQUE("ordine_id")
);
--> statement-breakpoint
CREATE TABLE "ddt_righe" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ddt_righe_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"ddt_id" integer NOT NULL,
	"descrizione" text NOT NULL,
	"qty" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "documenti" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "documenti_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"titolo" text NOT NULL,
	"tipo" text NOT NULL,
	"data" date NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eventi" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "eventi_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"data" date NOT NULL,
	"ora" time(0) NOT NULL,
	"titolo" text NOT NULL,
	"tipo" "tipo_evento" NOT NULL,
	"staff_id" integer NOT NULL,
	"cliente_id" integer
);
--> statement-breakpoint
CREATE TABLE "movimenti_magazzino" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "movimenti_magazzino_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"articolo_codice" text NOT NULL,
	"delta" integer NOT NULL,
	"causale" text NOT NULL,
	"ordine_id" integer,
	"staff_id" integer NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notifiche" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "notifiche_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"staff_id" integer NOT NULL,
	"testo" text NOT NULL,
	"href" text NOT NULL,
	"letta_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ordine_righe" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ordine_righe_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"ordine_id" integer NOT NULL,
	"articolo_codice" text NOT NULL,
	"descrizione" text NOT NULL,
	"qty" integer NOT NULL,
	"pronto" boolean DEFAULT false NOT NULL,
	"seriali" text DEFAULT '' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ordini" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "ordini_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"codice" text NOT NULL,
	"preventivo_id" integer,
	"cliente_id" integer NOT NULL,
	"titolo" text NOT NULL,
	"stato" "stato_ordine" DEFAULT 'Da preparare' NOT NULL,
	"tecnico_id" integer,
	"corriere" "corriere",
	"tracking" text DEFAULT '' NOT NULL,
	"note_tecniche" text DEFAULT '' NOT NULL,
	"prelevato_il" timestamp with time zone,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ordini_codice_unique" UNIQUE("codice"),
	CONSTRAINT "ordini_preventivo_id_unique" UNIQUE("preventivo_id")
);
--> statement-breakpoint
CREATE TABLE "permessi" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "permessi_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"codice" text NOT NULL,
	"staff_id" integer NOT NULL,
	"tipo" text NOT NULL,
	"dal" date NOT NULL,
	"al" date NOT NULL,
	"motivo" text DEFAULT '' NOT NULL,
	"stato" "stato_permesso" DEFAULT 'In attesa' NOT NULL,
	"deciso_da_id" integer,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "permessi_codice_unique" UNIQUE("codice"),
	CONSTRAINT "permessi_periodo" CHECK ("permessi"."al" >= "permessi"."dal")
);
--> statement-breakpoint
CREATE TABLE "preventivi" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "preventivi_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"codice" text NOT NULL,
	"cliente_id" integer NOT NULL,
	"responsabile_id" integer NOT NULL,
	"titolo" text NOT NULL,
	"stato" "stato_preventivo" DEFAULT 'Bozza' NOT NULL,
	"versione" integer DEFAULT 1 NOT NULL,
	"motivo_ceo" text DEFAULT '' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "preventivi_codice_unique" UNIQUE("codice")
);
--> statement-breakpoint
CREATE TABLE "preventivo_righe" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "preventivo_righe_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"preventivo_id" integer NOT NULL,
	"articolo_codice" text NOT NULL,
	"descrizione" text NOT NULL,
	"prezzo" numeric(12, 2) NOT NULL,
	"costo" numeric(12, 2) NOT NULL,
	"qty" integer NOT NULL,
	"sconto" numeric(5, 2) DEFAULT 0 NOT NULL,
	CONSTRAINT "preventivo_righe_qty" CHECK ("preventivo_righe"."qty" >= 1),
	CONSTRAINT "preventivo_righe_sconto" CHECK ("preventivo_righe"."sconto" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "richieste_modifica" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "richieste_modifica_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"codice" text NOT NULL,
	"ordine_id" integer NOT NULL,
	"richiedente_id" integer NOT NULL,
	"oggetto" text NOT NULL,
	"impatto" text NOT NULL,
	"stato" "stato_modifica" DEFAULT 'In attesa CEO' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "richieste_modifica_codice_unique" UNIQUE("codice")
);
--> statement-breakpoint
CREATE TABLE "staff" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "staff_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"auth_user_id" uuid,
	"nome" text NOT NULL,
	"ruolo" "ruolo" NOT NULL,
	"qualifica" text NOT NULL,
	"email" text NOT NULL,
	"telefono" text DEFAULT '' NOT NULL,
	"contratto" text DEFAULT '' NOT NULL,
	"assunto_il" date NOT NULL,
	"ferie_residue" integer DEFAULT 0 NOT NULL,
	"attivo" boolean DEFAULT true NOT NULL,
	CONSTRAINT "staff_auth_user_id_unique" UNIQUE("auth_user_id"),
	CONSTRAINT "staff_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "storico" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "storico_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"cliente_id" integer,
	"preventivo_id" integer,
	"ordine_id" integer,
	"testo" text NOT NULL,
	"autore" text NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "storico_un_solo_padre" CHECK (num_nonnulls("storico"."cliente_id", "storico"."preventivo_id", "storico"."ordine_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "trattative" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "trattative_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"cliente_id" integer NOT NULL,
	"titolo" text NOT NULL,
	"fase" "fase_trattativa" DEFAULT 'contatto' NOT NULL,
	"valore" numeric(12, 2) DEFAULT 0 NOT NULL,
	"responsabile_id" integer NOT NULL,
	"prossima_azione" text DEFAULT '' NOT NULL,
	"entro" date,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "buste_paga" ADD CONSTRAINT "buste_paga_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comunicazioni" ADD CONSTRAINT "comunicazioni_autore_id_staff_id_fk" FOREIGN KEY ("autore_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comunicazioni_letture" ADD CONSTRAINT "comunicazioni_letture_comunicazione_id_comunicazioni_id_fk" FOREIGN KEY ("comunicazione_id") REFERENCES "public"."comunicazioni"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "comunicazioni_letture" ADD CONSTRAINT "comunicazioni_letture_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ddt" ADD CONSTRAINT "ddt_ordine_id_ordini_id_fk" FOREIGN KEY ("ordine_id") REFERENCES "public"."ordini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ddt_righe" ADD CONSTRAINT "ddt_righe_ddt_id_ddt_id_fk" FOREIGN KEY ("ddt_id") REFERENCES "public"."ddt"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventi" ADD CONSTRAINT "eventi_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eventi" ADD CONSTRAINT "eventi_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimenti_magazzino" ADD CONSTRAINT "movimenti_magazzino_articolo_codice_articoli_codice_fk" FOREIGN KEY ("articolo_codice") REFERENCES "public"."articoli"("codice") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimenti_magazzino" ADD CONSTRAINT "movimenti_magazzino_ordine_id_ordini_id_fk" FOREIGN KEY ("ordine_id") REFERENCES "public"."ordini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "movimenti_magazzino" ADD CONSTRAINT "movimenti_magazzino_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifiche" ADD CONSTRAINT "notifiche_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD CONSTRAINT "ordine_righe_ordine_id_ordini_id_fk" FOREIGN KEY ("ordine_id") REFERENCES "public"."ordini"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD CONSTRAINT "ordine_righe_articolo_codice_articoli_codice_fk" FOREIGN KEY ("articolo_codice") REFERENCES "public"."articoli"("codice") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordini" ADD CONSTRAINT "ordini_preventivo_id_preventivi_id_fk" FOREIGN KEY ("preventivo_id") REFERENCES "public"."preventivi"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordini" ADD CONSTRAINT "ordini_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordini" ADD CONSTRAINT "ordini_tecnico_id_staff_id_fk" FOREIGN KEY ("tecnico_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permessi" ADD CONSTRAINT "permessi_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "permessi" ADD CONSTRAINT "permessi_deciso_da_id_staff_id_fk" FOREIGN KEY ("deciso_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventivi" ADD CONSTRAINT "preventivi_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventivi" ADD CONSTRAINT "preventivi_responsabile_id_staff_id_fk" FOREIGN KEY ("responsabile_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventivo_righe" ADD CONSTRAINT "preventivo_righe_preventivo_id_preventivi_id_fk" FOREIGN KEY ("preventivo_id") REFERENCES "public"."preventivi"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventivo_righe" ADD CONSTRAINT "preventivo_righe_articolo_codice_articoli_codice_fk" FOREIGN KEY ("articolo_codice") REFERENCES "public"."articoli"("codice") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_modifica" ADD CONSTRAINT "richieste_modifica_ordine_id_ordini_id_fk" FOREIGN KEY ("ordine_id") REFERENCES "public"."ordini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_modifica" ADD CONSTRAINT "richieste_modifica_richiedente_id_staff_id_fk" FOREIGN KEY ("richiedente_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storico" ADD CONSTRAINT "storico_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storico" ADD CONSTRAINT "storico_preventivo_id_preventivi_id_fk" FOREIGN KEY ("preventivo_id") REFERENCES "public"."preventivi"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "storico" ADD CONSTRAINT "storico_ordine_id_ordini_id_fk" FOREIGN KEY ("ordine_id") REFERENCES "public"."ordini"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trattative" ADD CONSTRAINT "trattative_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trattative" ADD CONSTRAINT "trattative_responsabile_id_staff_id_fk" FOREIGN KEY ("responsabile_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "buste_paga_staff_id_mese_index" ON "buste_paga" USING btree ("staff_id","mese");--> statement-breakpoint
CREATE INDEX "eventi_data_index" ON "eventi" USING btree ("data");--> statement-breakpoint
CREATE INDEX "movimenti_magazzino_articolo_codice_creato_il_index" ON "movimenti_magazzino" USING btree ("articolo_codice","creato_il");--> statement-breakpoint
CREATE INDEX "notifiche_staff_id_creato_il_index" ON "notifiche" USING btree ("staff_id","creato_il");--> statement-breakpoint
CREATE INDEX "ordine_righe_ordine_id_index" ON "ordine_righe" USING btree ("ordine_id");--> statement-breakpoint
CREATE INDEX "ordini_cliente_id_index" ON "ordini" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "ordini_tecnico_id_index" ON "ordini" USING btree ("tecnico_id");--> statement-breakpoint
CREATE INDEX "ordini_stato_index" ON "ordini" USING btree ("stato");--> statement-breakpoint
CREATE INDEX "permessi_staff_id_index" ON "permessi" USING btree ("staff_id");--> statement-breakpoint
CREATE INDEX "preventivi_cliente_id_index" ON "preventivi" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "preventivi_stato_index" ON "preventivi" USING btree ("stato");--> statement-breakpoint
CREATE UNIQUE INDEX "preventivo_righe_preventivo_id_articolo_codice_index" ON "preventivo_righe" USING btree ("preventivo_id","articolo_codice");--> statement-breakpoint
CREATE INDEX "storico_cliente_id_index" ON "storico" USING btree ("cliente_id");--> statement-breakpoint
CREATE INDEX "storico_preventivo_id_index" ON "storico" USING btree ("preventivo_id");--> statement-breakpoint
CREATE INDEX "storico_ordine_id_index" ON "storico" USING btree ("ordine_id");--> statement-breakpoint
CREATE INDEX "trattative_cliente_id_index" ON "trattative" USING btree ("cliente_id");