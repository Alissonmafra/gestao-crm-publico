ALTER TABLE public.agency_clients
  ADD COLUMN IF NOT EXISTS creatives_per_month integer,
  ADD COLUMN IF NOT EXISTS videos_per_month integer;