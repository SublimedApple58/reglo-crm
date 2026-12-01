-- Popup «Novità»: ultimo popup già chiuso dall'utente (NOVITA_ID in lib/novita.ts). Vuoto = mai chiuso.
ALTER TABLE users ADD COLUMN IF NOT EXISTS novita_seen text;
