-- Campanella e Storico (Gabriele, 10/12/2026). Solo aggiunte: una tabella nuova e una colonna nuova,
-- nessun dato esistente toccato.
-- notifications: le notifiche della campanella. Oggi solo le richieste di demo fuori orario
-- (kind = 'richiesta'): finché status = 'aperta' la card in Pipeline ha il riquadro giallo.
CREATE TABLE IF NOT EXISTS notifications (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  kind text NOT NULL,
  autoscuola_id text,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'aperta',
  read_at timestamp,
  handled_at timestamp,
  handled_by text,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_user ON notifications (user_id, created_at);
CREATE INDEX IF NOT EXISTS notifications_autoscuola ON notifications (autoscuola_id, status);
-- activities.source: da dove è stato fatto uno spostamento (pipeline, scheda, focus, prenotazione,
-- appuntamento, automatico). Vuoto per le righe di prima: lo Storico lo ricava dal testo quando può.
ALTER TABLE activities ADD COLUMN IF NOT EXISTS source text;
