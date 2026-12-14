ALTER TABLE "articoli" ADD COLUMN "ean" text;--> statement-breakpoint
ALTER TABLE "articoli" ADD CONSTRAINT "articoli_ean_unique" UNIQUE("ean");