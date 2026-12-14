CREATE TABLE "log_attivita" (
  "id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "log_attivita_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
  "staff_id" integer NOT NULL,
  "nome" text NOT NULL,
  "ruolo" "ruolo" NOT NULL,
  "azione" text NOT NULL,
  "creato_il" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "log_attivita_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action
);
--> statement-breakpoint
CREATE INDEX "log_attivita_creato_il_id_index" ON "log_attivita" USING btree ("creato_il","id");
--> statement-breakpoint
CREATE INDEX "log_attivita_staff_id_creato_il_index" ON "log_attivita" USING btree ("staff_id","creato_il");
