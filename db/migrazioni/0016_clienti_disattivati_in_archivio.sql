-- #95: «Disattiva cliente» non c'è più. I clienti disattivati passano in archivio con la stessa data, persona e motivo.
-- Le colonne di disattivazione e la tabella richieste_cliente restano finché i dati online non sono verificati.
UPDATE "clienti"
SET "archiviato_il" = "disattivato_il", "archiviato_da_id" = "disattivato_da_id", "motivo_archivio" = "motivo_disattivazione"
WHERE "disattivato_il" IS NOT NULL AND "archiviato_il" IS NULL;--> statement-breakpoint
UPDATE "richieste_cliente"
SET "stato" = 'Rifiutata', "deciso_il" = now(), "commento" = 'Richiesta chiusa: la disattivazione dei clienti è stata tolta, al suo posto c''è l''archivio.'
WHERE "stato" = 'In attesa CEO';
