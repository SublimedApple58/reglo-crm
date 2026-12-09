-- Prossimo richiamo (specifiche CRM Sales, sezione 5): con chi riparlare. Vuoto = titolare.
-- La data resta in follow_up_at (ora italiana scritta come UTC).
ALTER TABLE autoscuole ADD COLUMN IF NOT EXISTS callback_contact text;
