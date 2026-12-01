-- Assegnazioni: un solo sales per regione e registro dei passaggi (per poterli ripristinare).
-- Solo aggiunte. L'indice fallisce se una regione ha più sales: in quel caso NON forzarlo, va deciso chi tenere.
CREATE UNIQUE INDEX IF NOT EXISTS sales_territories_region_unique ON sales_territories (region);

-- Senza vincoli verso users: il registro resta anche se un utente viene eliminato.
CREATE TABLE IF NOT EXISTS region_assignment_log (
  id serial PRIMARY KEY,
  region text NOT NULL,
  from_user_id text,
  to_user_id text,
  previous jsonb NOT NULL,
  changed_by text NOT NULL,
  created_at timestamp DEFAULT now() NOT NULL
);
