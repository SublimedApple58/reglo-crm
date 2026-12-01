-- Nuovo stato «Da richiamare». Solo una riga nuova: le esistenti non si toccano.
-- Nomi, colori e ordine mostrati arrivano da STAGES in lib/constants.ts ("order" qui non è usato).
INSERT INTO pipeline_stages (id, label, color, tone, "order")
VALUES ('da_richiamare', 'Da richiamare', '#5b7a99', 'slate', 12)
ON CONFLICT (id) DO NOTHING;
