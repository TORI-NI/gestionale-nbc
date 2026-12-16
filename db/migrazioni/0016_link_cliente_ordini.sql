ALTER TABLE "ordini" ADD COLUMN "codice_pubblico" text;--> statement-breakpoint
ALTER TABLE "ordini" ADD COLUMN "nota_cliente" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ordini" ADD COLUMN "nota_cliente_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ordini" ADD CONSTRAINT "ordini_codice_pubblico_unique" UNIQUE("codice_pubblico");