-- Focus, Classifica e Home (specifiche CRM Sales, sezioni 9 e 10). Solo tabelle nuove:
-- nessun dato esistente toccato.
CREATE TABLE IF NOT EXISTS focus_outcomes (
  id serial PRIMARY KEY,
  user_id text NOT NULL REFERENCES users(id),
  autoscuola_id text,
  outcome text NOT NULL,
  points integer NOT NULL,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS focus_outcomes_user_created ON focus_outcomes (user_id, created_at);

CREATE TABLE IF NOT EXISTS user_settings (
  user_id text PRIMARY KEY REFERENCES users(id),
  focus_theme text NOT NULL DEFAULT 'dark',
  focus_dnd boolean NOT NULL DEFAULT false,
  calc_goal integer,
  calc_days text,
  updated_at timestamp NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS home_done (
  user_id text NOT NULL REFERENCES users(id),
  day text NOT NULL,
  item_id text NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day, item_id)
);
