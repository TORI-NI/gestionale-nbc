ALTER TABLE "preventivi" ADD COLUMN "trattativa_id" integer;--> statement-breakpoint
ALTER TABLE "preventivi" ADD CONSTRAINT "preventivi_trattativa_id_trattative_id_fk" FOREIGN KEY ("trattativa_id") REFERENCES "public"."trattative"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "preventivi_trattativa_id_index" ON "preventivi" USING btree ("trattativa_id");