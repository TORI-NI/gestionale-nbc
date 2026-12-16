ALTER TYPE "public"."stato_preventivo" ADD VALUE 'Non accettato';--> statement-breakpoint
ALTER TYPE "public"."tipo_scheda" ADD VALUE 'Ordine';--> statement-breakpoint
ALTER TABLE "ordini" ADD COLUMN "archiviato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ordini" ADD COLUMN "archiviato_da_id" integer;--> statement-breakpoint
ALTER TABLE "ordini" ADD COLUMN "motivo_archivio" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ordini" ADD CONSTRAINT "ordini_archiviato_da_id_staff_id_fk" FOREIGN KEY ("archiviato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;