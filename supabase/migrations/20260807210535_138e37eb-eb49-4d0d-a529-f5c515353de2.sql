ALTER TABLE public.whatsapp_campaigns
  ADD COLUMN IF NOT EXISTS delay_seconds_max integer,
  ADD COLUMN IF NOT EXISTS scheduled_start_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS daily_limit integer,
  ADD COLUMN IF NOT EXISTS daily_sent_count integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS daily_count_date date,
  ADD COLUMN IF NOT EXISTS send_window_start time without time zone,
  ADD COLUMN IF NOT EXISTS send_window_end time without time zone;

CREATE INDEX IF NOT EXISTS idx_whatsapp_campaigns_status_scheduled
  ON public.whatsapp_campaigns (status, scheduled_start_at);