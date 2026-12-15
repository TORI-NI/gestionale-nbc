CREATE TABLE "modifiche_fiscali" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "modifiche_fiscali_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"cliente_id" integer NOT NULL,
	"campo" text NOT NULL,
	"prima" text NOT NULL,
	"nuovo" text NOT NULL,
	"richiedente_id" integer NOT NULL,
	"stato" "stato_modifica" DEFAULT 'In attesa CEO' NOT NULL,
	"deciso_da_id" integer,
	"deciso_il" timestamp with time zone,
	"commento" text DEFAULT '' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "richieste_proroga" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "richieste_proroga_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"preventivo_id" integer NOT NULL,
	"scadenza_prima" date,
	"scadenza_nuova" date NOT NULL,
	"motivo" text DEFAULT '' NOT NULL,
	"richiedente_id" integer NOT NULL,
	"stato" "stato_modifica" DEFAULT 'In attesa CEO' NOT NULL,
	"deciso_da_id" integer,
	"deciso_il" timestamp with time zone,
	"commento" text DEFAULT '' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "responsabile_id" integer;--> statement-breakpoint
-- Clienti già presenti: responsabile della trattativa più recente, altrimenti del preventivo più recente, altrimenti il CEO.
UPDATE "clienti" c SET "responsabile_id" = coalesce(
	(SELECT t."responsabile_id" FROM "trattative" t WHERE t."cliente_id" = c."id" ORDER BY t."creato_il" DESC, t."id" DESC LIMIT 1),
	(SELECT p."responsabile_id" FROM "preventivi" p WHERE p."cliente_id" = c."id" ORDER BY p."creato_il" DESC, p."id" DESC LIMIT 1),
	(SELECT s."id" FROM "staff" s WHERE s."ruolo" = 'ceo' ORDER BY s."attivo" DESC, s."id" LIMIT 1)
);--> statement-breakpoint
ALTER TABLE "clienti" ALTER COLUMN "responsabile_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "modifiche_fiscali" ADD CONSTRAINT "modifiche_fiscali_cliente_id_clienti_id_fk" FOREIGN KEY ("cliente_id") REFERENCES "public"."clienti"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modifiche_fiscali" ADD CONSTRAINT "modifiche_fiscali_richiedente_id_staff_id_fk" FOREIGN KEY ("richiedente_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "modifiche_fiscali" ADD CONSTRAINT "modifiche_fiscali_deciso_da_id_staff_id_fk" FOREIGN KEY ("deciso_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_proroga" ADD CONSTRAINT "richieste_proroga_preventivo_id_preventivi_id_fk" FOREIGN KEY ("preventivo_id") REFERENCES "public"."preventivi"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_proroga" ADD CONSTRAINT "richieste_proroga_richiedente_id_staff_id_fk" FOREIGN KEY ("richiedente_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "richieste_proroga" ADD CONSTRAINT "richieste_proroga_deciso_da_id_staff_id_fk" FOREIGN KEY ("deciso_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "modifiche_fiscali_una_aperta" ON "modifiche_fiscali" USING btree ("cliente_id","campo") WHERE "modifiche_fiscali"."stato" = 'In attesa CEO';--> statement-breakpoint
CREATE UNIQUE INDEX "richieste_proroga_una_aperta" ON "richieste_proroga" USING btree ("preventivo_id") WHERE "richieste_proroga"."stato" = 'In attesa CEO';--> statement-breakpoint
ALTER TABLE "clienti" ADD CONSTRAINT "clienti_responsabile_id_staff_id_fk" FOREIGN KEY ("responsabile_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;