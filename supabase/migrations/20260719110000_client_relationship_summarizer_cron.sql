DO $$ BEGIN PERFORM cron.unschedule('client-relationship-summarizer-daily'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

SELECT cron.schedule(
  'client-relationship-summarizer-daily',
  '0 9 * * *', -- 09:00 UTC = 06:00 America/Sao_Paulo
  $$
  SELECT net.http_post(
    url := 'https://seuprojetoref.supabase.co/functions/v1/client-relationship-summarizer',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'SUA_CHAVE_ANON_SUPABASE_AQUI',
      'Authorization', 'Bearer SUA_CHAVE_ANON_SUPABASE_AQUI'
    ),
    body := '{}'::jsonb
  );
  $$
);
