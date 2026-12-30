-- Due disponibilità (Gabriele, 30/12/2026): quando si lavora e quando i clienti possono prenotare.
-- availability_recurring / availability_weeks restano com'erano e sono gli orari per i clienti.
-- Qui nascono le due tabelle degli orari di lavoro, che partono da una copia di quelli attuali.
-- Solo aggiunte. Rieseguire il file non fa niente: la copia avviene solo quando le tabelle vengono create.
DO $$
BEGIN
  IF to_regclass('public.work_recurring') IS NULL THEN
    CREATE TABLE public.work_recurring (
      user_id text NOT NULL REFERENCES public.users(id),
      from_week date NOT NULL CHECK (extract(isodow from from_week) = 1),
      slots integer[] NOT NULL,
      created_at timestamp DEFAULT now() NOT NULL,
      updated_at timestamp DEFAULT now() NOT NULL,
      PRIMARY KEY (user_id, from_week)
    );
    INSERT INTO public.work_recurring (user_id, from_week, slots)
      SELECT user_id, from_week, slots FROM public.availability_recurring;
  END IF;

  IF to_regclass('public.work_weeks') IS NULL THEN
    CREATE TABLE public.work_weeks (
      user_id text NOT NULL REFERENCES public.users(id),
      week date NOT NULL CHECK (extract(isodow from week) = 1),
      slots integer[] NOT NULL,
      created_at timestamp DEFAULT now() NOT NULL,
      updated_at timestamp DEFAULT now() NOT NULL,
      PRIMARY KEY (user_id, week)
    );
    INSERT INTO public.work_weeks (user_id, week, slots)
      SELECT user_id, week, slots FROM public.availability_weeks;
  END IF;
END $$;
