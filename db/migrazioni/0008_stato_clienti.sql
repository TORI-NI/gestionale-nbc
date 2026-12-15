CREATE TYPE "public"."canale_cliente" AS ENUM('Telefono', 'Email', 'WhatsApp', 'Negozio', 'Sito web', 'Passaparola', 'Altro', 'Non indicato');--> statement-breakpoint
CREATE TYPE "public"."tipo_richiesta_cliente" AS ENUM('Disattivazione', 'Riattivazione');--> statement-breakpoint
CREATE TABLE "richieste_cliente" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "richieste_cliente_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"cliente_id" integer NOT NULL,
	"tipo" "tipo_richiesta_cliente" NOT NULL,
	"richiedente_id" integer NOT NULL,
	"motivo" text NOT NULL,
	"stato" "stato_modifica" DEFAULT 'In attesa CEO' NOT NULL,
	"deciso_da_id" integer,
	"deciso_il" timestamp with time zone,
	"commento" text DEFAULT '' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "canale" "canale_cliente" DEFAULT 'Non indicato' NOT NULL;--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "disattivato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "disattivato_da_id" integer;--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "motivo_disattivazione" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "richieste_cliente" ADD CONSTRAINT "richieste_cliente_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_cliente" ADD CONSTRAINT "richieste_cliente_richiedente_id_staff_id_fk" FOREIGN KEY ("richiedente_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_cliente" ADD CONSTRAINT "richieste_cliente_deciso_da_id_staff_id_fk" FOREIGN KEY ("deciso_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "richieste_cliente_una_aperta" ON "richieste_cliente" USING btree ("cliente_id") WHERE "richieste_cliente"."stato" = 'In attesa CEO';--> statement-breakpoint
ALTER TABLE "clienti" ADD CONSTRAINT "clienti_disattivato_da_id_staff_id_fk" FOREIGN KEY ("disattivato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;