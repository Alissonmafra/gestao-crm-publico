-- Reuniões de Resultados: agora podem virar evento de verdade no Google
-- Calendar (com Meet), não só um registro histórico. scheduled_time NULL
-- mantém o uso atual (lançar uma reunião já realizada, sem agenda).
ALTER TABLE public.cs_results_meetings
  ADD COLUMN scheduled_time time,
  ADD COLUMN duration_minutes integer NOT NULL DEFAULT 60,
  ADD COLUMN client_emails text[] NOT NULL DEFAULT '{}',
  ADD COLUMN organizer_staff_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  ADD COLUMN google_event_id text,
  ADD COLUMN meet_link text,
  ADD COLUMN sync_error text;
