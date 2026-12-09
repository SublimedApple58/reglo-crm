-- Stati della pipeline di dicembre 2026 (specifiche CRM Sales, sezione 1).
-- Solo aggiunte: le righe vecchie (follow_up, email, in_attesa, abbandonato) restano per il vincolo e per lo storico.
-- Nomi, colori e ordine veri stanno in STAGES (lib/constants.ts), non qui.
INSERT INTO pipeline_stages (id, label, color, tone, "order") VALUES
  ('non_risponde', 'Non risponde', '#CBD5E1', 'attivi', 1),
  ('post_demo', 'Post demo', '#3B82F6', 'attivi', 5),
  ('contratto_inviato', 'Contratto inviato', '#14B8A6', 'attivi', 7),
  ('contratto_firmato', 'Contratto firmato', '#0F766E', 'attivi', 8),
  ('fattura_inviata', 'Fattura inviata', '#0E7490', 'attivi', 9),
  ('da_risentire', 'Da risentire più avanti', '#C4B5FD', 'uscita', 11),
  ('ex_cliente', 'Ex cliente', '#8B5E3C', 'uscita', 15),
  ('non_valido', 'Non valido', '#57534E', 'uscita', 16)
ON CONFLICT (id) DO NOTHING;

-- Durata della prova scelta (vuoto = 31 giorni) e mese di ricontatto di «Da risentire più avanti».
ALTER TABLE autoscuole ADD COLUMN IF NOT EXISTS trial_days integer;
ALTER TABLE autoscuole ADD COLUMN IF NOT EXISTS recontact_at timestamp;
