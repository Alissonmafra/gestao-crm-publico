ALTER TABLE public.agency_clients ADD COLUMN IF NOT EXISTS has_google_meu_negocio boolean NOT NULL DEFAULT false;
