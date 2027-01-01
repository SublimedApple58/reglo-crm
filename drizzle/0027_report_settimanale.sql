-- Report settimanale (Gabriele, 1/1/2027). Solo aggiunte: colonne vuote e tabelle nuove, nessuna riga cambia.

-- 1. Durata vera di ogni chiamata in Focus, in secondi
ALTER TABLE "focus_outcomes" ADD COLUMN IF NOT EXISTS "seconds" integer;

-- 2. Demo e incontri: durata prevista, esito (fatta, no_show, spostata) e durata vera.
-- outcome_for = l'orario a cui si riferisce l'esito: se la demo viene spostata, l'esito si richiede
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "planned_minutes" integer;
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "outcome" text;
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "outcome_minutes" integer;
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "outcome_for" timestamp;
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "outcome_at" timestamp;
ALTER TABLE "activities" ADD COLUMN IF NOT EXISTS "outcome_by" text REFERENCES "users"("id");

-- 3. Ferie, segnate da un admin
CREATE TABLE IF NOT EXISTS "time_off" (
  "user_id" text NOT NULL REFERENCES "users"("id"),
  "day" date NOT NULL,
  "created_by" text NOT NULL REFERENCES "users"("id"),
  "created_at" timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY ("user_id", "day")
);

-- 4. Ogni cambio di «Quando lavoro», con il momento in cui è stato salvato
CREATE TABLE IF NOT EXISTS "work_changes" (
  "id" serial PRIMARY KEY,
  "user_id" text NOT NULL REFERENCES "users"("id"),
  "before" jsonb NOT NULL,
  "after" jsonb NOT NULL,
  "created_at" timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "work_changes_user_idx" ON "work_changes" ("user_id", "created_at");

-- 5. Settimane chiuse
CREATE TABLE IF NOT EXISTS "weekly_reports" (
  "week" date NOT NULL,
  "user_id" text NOT NULL REFERENCES "users"("id"),
  "data" jsonb NOT NULL,
  "closed_at" timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY ("week", "user_id")
);
