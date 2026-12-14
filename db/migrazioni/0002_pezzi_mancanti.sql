ALTER TABLE "ordine_righe" ADD COLUMN "mancante_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "mancante_da_id" integer;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "mancante_motivo" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "mancante_qty" integer;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "mancante_nota" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "arrivo_previsto" date;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD CONSTRAINT "ordine_righe_mancante_da_id_staff_id_fk" FOREIGN KEY ("mancante_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD CONSTRAINT "ordine_righe_mancante_qty_positiva" CHECK ("ordine_righe"."mancante_qty" is null or "ordine_righe"."mancante_qty" > 0);