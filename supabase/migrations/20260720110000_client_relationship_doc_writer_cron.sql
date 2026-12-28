DO $$ BEGIN PERFORM cron.unschedule('client-relationship-doc-writer-weekly'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

SELECT cron.schedule(
  'client-relationship-doc-writer-weekly',
  '0 9 * * 1', -- 09:00 UTC toda segunda = 06:00 America/Sao_Paulo
  $$
  SELECT net.http_post(
    url := 'https://seuprojetoref.supabase.co/functions/v1/client-relationship-doc-writer',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', 'SUA_CHAVE_ANON_SUPABASE_AQUI',
      'Authorization', 'Bearer SUA_CHAVE_ANON_SUPABASE_AQUI'
    ),
    body := '{}'::jsonb
  );
  $$
);
