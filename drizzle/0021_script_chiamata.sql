-- Script di chiamata (specifiche CRM Sales, sezione 8): fasi barrate, note e problema per autoscuola.
-- Tabella nuova, nessun dato esistente toccato.
CREATE TABLE IF NOT EXISTS script_notes (
  autoscuola_id text PRIMARY KEY REFERENCES autoscuole(id),
  state jsonb NOT NULL,
  activity_id integer,
  updated_by text REFERENCES users(id),
  updated_at timestamp NOT NULL DEFAULT now()
);
