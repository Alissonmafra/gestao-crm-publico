-- Agendamento, limite diário e intervalo aleatório (anti-bloqueio) pras
-- Campanhas de WhatsApp.
ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS scheduled_start_at timestamptz;

ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS daily_limit integer;

ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS daily_sent_count integer NOT NULL DEFAULT 0;

ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS daily_count_date date;

ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS send_window_start time;

ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS send_window_end time;

ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS delay_seconds_max integer;
