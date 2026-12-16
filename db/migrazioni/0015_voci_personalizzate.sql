ALTER TABLE "modello_righe" ALTER COLUMN "articolo_codice" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "ordine_righe" ALTER COLUMN "articolo_codice" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "preventivo_righe" ALTER COLUMN "articolo_codice" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "modello_righe" ADD COLUMN "servizio" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "modello_righe" ADD COLUMN "descrizione" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "modello_righe" ADD COLUMN "prezzo" numeric(12, 2) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "modello_righe" ADD COLUMN "costo" numeric(12, 2) DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "servizio" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "preventivo_righe" ADD COLUMN "servizio" boolean DEFAULT false NOT NULL;