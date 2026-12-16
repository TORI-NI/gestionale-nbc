ALTER TABLE "preventivi" ADD COLUMN "inviato_il" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "deciso_il" timestamp with time zone;--> statement-breakpoint
-- #109: per i preventivi esistenti le date si ricavano dalla cronologia (ultimo invio, prima risposta del cliente)
UPDATE "preventivi" p SET "inviato_il" = s.il FROM (SELECT "preventivo_id", max("creato_il") AS il FROM "storico" WHERE "testo" LIKE 'PDF inviato%' GROUP BY "preventivo_id") s WHERE s."preventivo_id" = p."id";--> statement-breakpoint
UPDATE "preventivi" p SET "deciso_il" = s.il FROM (SELECT "preventivo_id", min("creato_il") AS il FROM "storico" WHERE "testo" LIKE 'Cliente ha accettato%' OR "testo" LIKE 'Il cliente non ha accettato%' GROUP BY "preventivo_id") s WHERE s."preventivo_id" = p."id" AND p."stato" IN ('Accettato', 'Non accettato');
