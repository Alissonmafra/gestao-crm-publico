-- Bug: o atraso acumulado contava 26 semanas pra trás a partir do start_date do
-- cliente mesmo quando ele NUNCA teve nenhum post no Calendário de Conteúdo (social_posts
-- vazio) — gerava números como "+52" sem nenhum cartão atrasado correspondente em
-- lugar nenhum do sistema, porque não há base real pra julgar. Agora o acúmulo só
-- começa a contar a partir do primeiro post que o cliente já teve (de qualquer
-- status), ou da semana atual se nunca teve nenhum — sem histórico, não há base
-- pra acusar atraso.
CREATE OR REPLACE FUNCTION public.get_content_delivery_backlog(p_account_id uuid)
 RETURNS TABLE(tipo text, meta_semanal integer, entregue_semana_atual integer, meta_mensal integer, entregue_mes_atual integer, atraso_acumulado integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_client record;
  v_week_start date;
  v_today_week_start date;
  v_month_start date;
  v_first_post_week date;
  v_deficit_criativos integer := 0;
  v_deficit_videos integer := 0;
  v_meta_criativos integer;
  v_meta_videos integer;
  v_entregue_criativos integer;
  v_entregue_videos integer;
  v_entregue_criativos_mes integer;
  v_entregue_videos_mes integer;
BEGIN
  SELECT * INTO v_client FROM public.agency_clients WHERE account_id = p_account_id LIMIT 1;
  IF NOT FOUND OR (NOT v_client.has_social_media AND NOT v_client.has_video_maker) THEN
    RETURN;
  END IF;

  v_meta_criativos := CEIL(COALESCE(v_client.creatives_per_month, 0) / 4.0);
  v_meta_videos := CEIL(COALESCE(v_client.videos_per_month, 0) / 4.0);
  v_today_week_start := date_trunc('week', CURRENT_DATE)::date;
  v_month_start := date_trunc('month', CURRENT_DATE)::date;

  SELECT date_trunc('week', MIN(publish_date))::date INTO v_first_post_week
  FROM public.social_posts WHERE account_id = p_account_id;

  IF v_first_post_week IS NULL THEN
    -- Nunca teve nenhum post: sem base pra acumular atraso histórico.
    v_week_start := v_today_week_start;
  ELSE
    v_week_start := date_trunc('week', GREATEST(v_client.start_date, CURRENT_DATE - INTERVAL '26 weeks'))::date;
    v_week_start := GREATEST(v_week_start, v_first_post_week);
  END IF;

  WHILE v_week_start < v_today_week_start LOOP
    SELECT
      count(*) FILTER (WHERE NOT (format = 'Reels' OR form = 'Vídeo')),
      count(*) FILTER (WHERE format = 'Reels' OR form = 'Vídeo')
      INTO v_entregue_criativos, v_entregue_videos
    FROM public.social_posts
    WHERE account_id = p_account_id AND status = 'publicado'
      AND publish_date >= v_week_start AND publish_date < v_week_start + 7;

    v_deficit_criativos := GREATEST(0, v_deficit_criativos - GREATEST(0, v_entregue_criativos - v_meta_criativos) + GREATEST(0, v_meta_criativos - v_entregue_criativos));
    v_deficit_videos := GREATEST(0, v_deficit_videos - GREATEST(0, v_entregue_videos - v_meta_videos) + GREATEST(0, v_meta_videos - v_entregue_videos));

    v_week_start := v_week_start + 7;
  END LOOP;

  SELECT
    count(*) FILTER (WHERE NOT (format = 'Reels' OR form = 'Vídeo')),
    count(*) FILTER (WHERE format = 'Reels' OR form = 'Vídeo')
    INTO v_entregue_criativos, v_entregue_videos
  FROM public.social_posts
  WHERE account_id = p_account_id AND status = 'publicado'
    AND publish_date >= v_today_week_start AND publish_date < v_today_week_start + 7;

  SELECT
    count(*) FILTER (WHERE NOT (format = 'Reels' OR form = 'Vídeo')),
    count(*) FILTER (WHERE format = 'Reels' OR form = 'Vídeo')
    INTO v_entregue_criativos_mes, v_entregue_videos_mes
  FROM public.social_posts
  WHERE account_id = p_account_id AND status = 'publicado'
    AND publish_date >= v_month_start AND publish_date < (v_month_start + INTERVAL '1 month')::date;

  IF v_client.has_social_media THEN
    RETURN QUERY SELECT 'criativos'::text, v_meta_criativos, v_entregue_criativos,
      COALESCE(v_client.creatives_per_month, 0), v_entregue_criativos_mes, v_deficit_criativos;
  END IF;
  IF v_client.has_video_maker THEN
    RETURN QUERY SELECT 'videos'::text, v_meta_videos, v_entregue_videos,
      COALESCE(v_client.videos_per_month, 0), v_entregue_videos_mes, v_deficit_videos;
  END IF;
END;
$function$;
