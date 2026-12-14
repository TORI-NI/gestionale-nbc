ALTER TYPE "public"."tipo_articolo" ADD VALUE 'Computer' BEFORE 'Servizio';--> statement-breakpoint
ALTER TABLE "articoli" ADD COLUMN "attivo" boolean DEFAULT true NOT NULL;