-- Add unique constraint on (account_id, google_event_id) for upsert to work
ALTER TABLE public.appointments
ADD CONSTRAINT appointments_account_google_event_unique
UNIQUE (account_id, google_event_id);