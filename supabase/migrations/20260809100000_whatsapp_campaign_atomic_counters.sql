-- Os contadores acumulados (sent_count/failed_count/daily_sent_count) da
-- campanha eram atualizados com "leia o valor atual, some e grave de volta"
-- feito em JavaScript — se duas chamadas rodarem ao mesmo tempo pra mesma
-- campanha (ex.: a aba aberta enviando manualmente + o cron
-- whatsapp-campaign-dispatcher pegando a mesma campanha), uma sobrescreve o
-- incremento da outra e o contador da campanha fica menor que a contagem
-- real de destinatários "sent" na tabela de destinatários.
--
-- Um único UPDATE ... SET x = x + n dentro de uma function é atômico no
-- Postgres (a segunda chamada concorrente espera o lock da primeira liberar
-- e enxerga o valor já incrementado) — elimina a corrida de vez.
CREATE OR REPLACE FUNCTION public.increment_campaign_counters(
  p_campaign_id uuid,
  p_sent integer,
  p_failed integer,
  p_today date
)
RETURNS SETOF public.whatsapp_campaigns
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN QUERY
  UPDATE public.whatsapp_campaigns
  SET
    sent_count = COALESCE(sent_count, 0) + p_sent,
    failed_count = COALESCE(failed_count, 0) + p_failed,
    daily_sent_count = CASE
      WHEN daily_count_date IS DISTINCT FROM p_today THEN p_sent
      ELSE COALESCE(daily_sent_count, 0) + p_sent
    END,
    daily_count_date = p_today,
    updated_at = now()
  WHERE id = p_campaign_id
  RETURNING *;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.increment_campaign_counters(uuid, integer, integer, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_campaign_counters(uuid, integer, integer, date) TO authenticated, service_role;
