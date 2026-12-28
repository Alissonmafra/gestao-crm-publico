-- Reuniões comerciais: a varredura de hora em hora (Fase 4 do Comercial).
--
-- NÃO é migration: rode à mão no banco (psql / SQL editor) no deploy, depois
-- de trocar __SERVICE_ROLE_KEY__ pela service role key real. A chave não fica
-- no repositório.
--
-- Horário: no Hub era '25 8-22 * * 1-6' em America/Sao_Paulo. O pg_cron roda
-- em UTC e São Paulo é UTC-3 (sem horário de verão), então 8h–20h BRT =
-- 11h–23h UTC → '25 11-23 * * 1-6' (minuto 25, de segunda a sábado).
-- O minuto 25 dá folga para o Meet fechar o arquivo da transcrição das
-- reuniões que acabaram na hora cheia.
--
-- A função responde na hora (202) e faz a varredura em segundo plano.

DO $$ BEGIN PERFORM cron.unschedule('commercial-meetings-sweep'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

SELECT cron.schedule(
  'commercial-meetings-sweep',
  '25 11-23 * * 1-6', -- 08:25–20:25 America/Sao_Paulo (UTC-3)
  $$
  SELECT net.http_post(
    url := 'https://gestao-vps.example.com/functions/v1/commercial-meetings',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'apikey', '__SERVICE_ROLE_KEY__',
      'Authorization', 'Bearer __SERVICE_ROLE_KEY__'
    ),
    body := '{"acao":"varredura"}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
