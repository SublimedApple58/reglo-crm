-- Cestino delle autoscuole (Gabriele, 31/12/2026). Solo una tabella nuova: nessuna riga esistente cambia.
-- «Elimina» salverà qui una copia completa (autoscuola, storico, script, documenti, contratti, provvigioni,
-- notifiche, Focus) nella stessa transazione in cui la toglie dalla Pipeline; «Ripristina» la rimette com'era.
CREATE TABLE IF NOT EXISTS "autoscuole_cestino" (
  "id" text PRIMARY KEY,                         -- stesso id dell'autoscuola
  "name" text NOT NULL,
  "town" text,
  "province" varchar(2),
  "assigned_to" text REFERENCES "users"("id"),   -- chi la seguiva
  "deleted_by" text NOT NULL REFERENCES "users"("id"),
  "deleted_at" timestamp NOT NULL DEFAULT now(),
  "data" jsonb NOT NULL                          -- la copia completa, tabella per tabella
);
CREATE INDEX IF NOT EXISTS "autoscuole_cestino_deleted_at_idx" ON "autoscuole_cestino" ("deleted_at" DESC);
