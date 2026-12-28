DO $$ BEGIN PERFORM cron.unschedule('whatsapp-campaign-dispatcher'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

SELECT cron.schedule(
  'whatsapp-campaign-dispatcher',
  '*/5 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://seuprojetoref.supabase.co/functions/v1/whatsapp-campaign-dispatcher',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'SUA_CHAVE_ANON_SUPABASE_AQUI',
      'Authorization', 'Bearer SUA_CHAVE_ANON_SUPABASE_AQUI'
    ),
    body := '{}'::jsonb
  );
  $$
);
