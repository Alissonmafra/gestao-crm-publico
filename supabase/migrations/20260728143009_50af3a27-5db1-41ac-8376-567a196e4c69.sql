DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'whatsapp-webhook-selfheal') THEN
    PERFORM cron.unschedule('whatsapp-webhook-selfheal');
  END IF;
END $$;

SELECT cron.schedule(
  'whatsapp-webhook-selfheal',
  '*/15 * * * *',
  $$
  SELECT net.http_post(
    url := 'https://seuprojetoref.supabase.co/functions/v1/whatsapp-evolution',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'SUA_CHAVE_ANON_SUPABASE_AQUI',
      'Authorization', 'Bearer SUA_CHAVE_ANON_SUPABASE_AQUI'
    ),
    body := jsonb_build_object('action','reconfigure_stale_webhooks','staleHours',1)
  );
  $$
);