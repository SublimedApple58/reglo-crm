-- Disponibilità dei sales. Le settimane sono indicate dal lunedì (ora italiana).
-- slots: fasce da 30 minuti, giorno * 24 + fascia (0–119; lunedì 8:00 = 0, venerdì 19:30 = 119).

-- Ripetizione: vale da from_week finché non ne comincia un'altra.
CREATE TABLE IF NOT EXISTS availability_recurring (
  user_id text NOT NULL REFERENCES users(id),
  from_week date NOT NULL CHECK (extract(isodow from from_week) = 1),
  slots integer[] NOT NULL,
  created_at timestamp DEFAULT now() NOT NULL,
  updated_at timestamp DEFAULT now() NOT NULL,
  PRIMARY KEY (user_id, from_week)
);

-- Eccezioni: valgono solo per la loro settimana e vincono sulla ripetizione.
CREATE TABLE IF NOT EXISTS availability_weeks (
  user_id text NOT NULL REFERENCES users(id),
  week date NOT NULL CHECK (extract(isodow from week) = 1),
  slots integer[] NOT NULL,
  created_at timestamp DEFAULT now() NOT NULL,
  updated_at timestamp DEFAULT now() NOT NULL,
  PRIMARY KEY (user_id, week)
);
