-- The Office Gallery. Le foto stanno su R2 (gallery/…); image_key vuota = polaroid senza foto.
-- Togliere una polaroid la nasconde (removed_at): riga e foto restano.
CREATE TABLE IF NOT EXISTS gallery_items (
  id text PRIMARY KEY,
  image_key text,
  caption text NOT NULL DEFAULT '',
  position integer NOT NULL,
  created_by text REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamp DEFAULT now() NOT NULL,
  updated_at timestamp DEFAULT now() NOT NULL,
  removed_at timestamp,
  removed_by text REFERENCES users(id) ON DELETE SET NULL
);
