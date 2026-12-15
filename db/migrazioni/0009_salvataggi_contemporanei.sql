CREATE TABLE "salvataggi_fermati" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "salvataggi_fermati_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"scheda" text NOT NULL,
	"href" text NOT NULL,
	"primo_id" integer,
	"primo_il" timestamp with time zone NOT NULL,
	"secondo_id" integer NOT NULL,
	"campi" text DEFAULT '' NOT NULL,
	"creato_il" timestamp with time zone DEFAULT now() NOT NULL,
	"risposta" text DEFAULT '' NOT NULL,
	"gestito_il" timestamp with time zone,
	"gestito_da_id" integer
);
--> statement-breakpoint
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
ALTER TABLE "staff" ADD COLUMN "delega_salvataggi" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "trattative" ADD COLUMN "aggiornato_il" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "trattative" ADD COLUMN "aggiornato_da_id" integer;--> statement-breakpoint
ALTER TABLE "salvataggi_fermati" ADD CONSTRAINT "salvataggi_fermati_primo_id_staff_id_fk" FOREIGN KEY ("primo_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salvataggi_fermati" ADD CONSTRAINT "salvataggi_fermati_secondo_id_staff_id_fk" FOREIGN KEY ("secondo_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "salvataggi_fermati" ADD CONSTRAINT "salvataggi_fermati_gestito_da_id_staff_id_fk" FOREIGN KEY ("gestito_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "salvataggi_fermati_creato_il_index" ON "salvataggi_fermati" USING btree ("creato_il");--> statement-breakpoint
ALTER TABLE "articoli" ADD CONSTRAINT "articoli_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "clienti" ADD CONSTRAINT "clienti_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordine_righe" ADD CONSTRAINT "ordine_righe_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ordini" ADD CONSTRAINT "ordini_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventivi" ADD CONSTRAINT "preventivi_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preventivo_righe" ADD CONSTRAINT "preventivo_righe_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trattative" ADD CONSTRAINT "trattative_aggiornato_da_id_staff_id_fk" FOREIGN KEY ("aggiornato_da_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;