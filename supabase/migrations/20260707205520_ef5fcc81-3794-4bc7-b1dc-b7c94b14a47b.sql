CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

DO $$ BEGIN PERFORM cron.unschedule('lead-followup-scheduler-tick'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN PERFORM cron.unschedule('whatsapp-queue-worker-tick');   EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN PERFORM cron.unschedule('lead-followup-email-worker-tick'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

SELECT cron.schedule(
  'lead-followup-scheduler-tick',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://seuprojetoref.supabase.co/functions/v1/lead-followup-scheduler',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'SUA_CHAVE_ANON_SUPABASE_AQUI',
      'Authorization', 'Bearer SUA_CHAVE_ANON_SUPABASE_AQUI'
    ),
    body := '{}'::jsonb
  );
  $$
);

SELECT cron.schedule(
  'whatsapp-queue-worker-tick',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://seuprojetoref.supabase.co/functions/v1/whatsapp-queue-worker',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'SUA_CHAVE_ANON_SUPABASE_AQUI',
      'Authorization', 'Bearer SUA_CHAVE_ANON_SUPABASE_AQUI'
    ),
    body := '{}'::jsonb
  );
  $$
);

SELECT cron.schedule(
  'lead-followup-email-worker-tick',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://seuprojetoref.supabase.co/functions/v1/lead-followup-email-worker',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'SUA_CHAVE_ANON_SUPABASE_AQUI',
      'Authorization', 'Bearer SUA_CHAVE_ANON_SUPABASE_AQUI'
    ),
    body := '{}'::jsonb
  );
  $$
);

-- Dispara imediatamente para processar o atraso acumulado
SELECT net.http_post(
  url := 'https://seuprojetoref.supabase.co/functions/v1/lead-followup-scheduler',
  headers := jsonb_build_object(
    'Content-Type', 'application/json',
    'apikey', 'SUA_CHAVE_ANON_SUPABASE_AQUI',
    'Authorization', 'Bearer SUA_CHAVE_ANON_SUPABASE_AQUI'
  ),
  body := '{}'::jsonb
);