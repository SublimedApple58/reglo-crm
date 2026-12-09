-- Focus: l'appuntamento resta legato alla Demo che l'ha prodotto (Gabriele, 9/12/2026).
-- Eliminando la Demo dal CRM i suoi punti se ne vanno. Solo una colonna nuova e un indice:
-- nessun dato esistente toccato (le righe di prima restano senza Demo).
ALTER TABLE focus_outcomes ADD COLUMN IF NOT EXISTS calendar_event_id text;
CREATE INDEX IF NOT EXISTS focus_outcomes_event ON focus_outcomes (calendar_event_id);
