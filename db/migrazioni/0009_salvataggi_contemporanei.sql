ALTER TABLE "articoli" ADD COLUMN "aggiornato_il" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "articoli" ADD COLUMN "aggiornato_da_id" integer;--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "aggiornato_il" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "clienti" ADD COLUMN "aggiornato_da_id" integer;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "aggiornato_il" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD COLUMN "aggiornato_da_id" integer;--> statement-breakpoint
ALTER TABLE "ordini" ADD COLUMN "aggiornato_il" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "ordini" ADD COLUMN "aggiornato_da_id" integer;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "aggiornato_il" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "preventivi" ADD COLUMN "aggiornato_da_id" integer;--> statement-breakpoint
ALTER TABLE "preventivo_righe" ADD COLUMN "aggiornato_il" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "preventivo_righe" ADD COLUMN "aggiornato_da_id" integer;--> statement-breakpoint
ALTER TABLE "trattative" ADD COLUMN "aggiornato_il" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "trattative" ADD COLUMN "aggiornato_da_id" integer;--> statement-breakpoint
ALTER TABLE "articoli" ADD CONSTRAINT "articoli_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clienti" ADD CONSTRAINT "clienti_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD CONSTRAINT "ordine_righe_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordini" ADD CONSTRAINT "ordini_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventivi" ADD CONSTRAINT "preventivi_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventivo_righe" ADD CONSTRAINT "preventivo_righe_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trattative" ADD CONSTRAINT "trattative_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;