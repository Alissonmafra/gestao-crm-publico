-- Detalhamento semana a semana do atraso acumulado — mesma janela/lógica de
-- get_content_delivery_backlog, só que devolvendo uma linha por semana em vez de
-- só o total, pra dar pra conferir de onde vem o número na tela (pedido do Alisson
-- depois de não conseguir identificar a origem do "+31" da Saleta).
CREATE OR REPLACE FUNCTION public.get_content_delivery_weekly_breakdown(p_account_id uuid)
 RETURNS TABLE(semana date, meta_criativos integer, entregue_criativos integer, meta_videos integer, entregue_videos integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_client record;
  v_week_start date;
  v_today_week_start date;
  v_first_post_week date;
  v_meta_criativos integer;
  v_meta_videos integer;
  v_entregue_criativos integer;
  v_entregue_videos integer;
BEGIN
  SELECT * INTO v_client FROM public.agency_clients WHERE account_id = p_account_id LIMIT 1;
  IF NOT FOUND OR (NOT v_client.has_social_media AND NOT v_client.has_video_maker) THEN
    RETURN;
  END IF;

  v_meta_criativos := CEIL(COALESCE(v_client.creatives_per_month, 0) / 4.0);
  v_meta_videos := CEIL(COALESCE(v_client.videos_per_month, 0) / 4.0);
  v_today_week_start := date_trunc('week', CURRENT_DATE)::date;

  SELECT date_trunc('week', MIN(publish_date))::date INTO v_first_post_week
  FROM public.social_posts WHERE account_id = p_account_id;

  IF v_first_post_week IS NULL THEN
    RETURN;
  END IF;

  v_week_start := date_trunc('week', GREATEST(v_client.start_date, CURRENT_DATE - INTERVAL '26 weeks'))::date;
  v_week_start := GREATEST(v_week_start, v_first_post_week);

  WHILE v_week_start < v_today_week_start LOOP
    SELECT
      count(*) FILTER (WHERE NOT (format = 'Reels' OR form = 'Vídeo')),
      count(*) FILTER (WHERE format = 'Reels' OR form = 'Vídeo')
      INTO v_entregue_criativos, v_entregue_videos
    FROM public.social_posts
    WHERE account_id = p_account_id AND status <> 'reprovado'
      AND publish_date >= v_week_start AND publish_date < v_week_start + 7;

    RETURN QUERY SELECT v_week_start, v_meta_criativos, v_entregue_criativos, v_meta_videos, v_entregue_videos;

    v_week_start := v_week_start + 7;
  END LOOP;
END;
$function$;
