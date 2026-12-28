-- Troca a geração de cards de "até o fim do contrato" (horizonte de 180 dias) por
-- "só a semana atual" (rolling). Mantém a mesma assinatura da função (p_horizon_days
-- continua existindo mas é ignorado) pra não duplicar overload na RPC do PostgREST.
--
-- 3 mudanças em relação à versão anterior (20260718100000_trimestral_recurrence.sql):
--   1. v_limit passa a ser o fim da semana ISO atual (segunda a domingo), não hoje+180d.
--   2. O responsável é relido ao vivo de agency_clients via responsible_role, em vez de
--      copiar o valor congelado da série (pra refletir troca de responsável sem esperar
--      a trigger de reatribuição em cards já existentes).
--   3. Item mensal/trimestral cujo dia cai em fim de semana: a TAREFA nasce no próximo
--      dia útil, mas o cursor da série (last_generated_until) não é deslocado, pra não
--      acumular deriva mês a mês.
CREATE OR REPLACE FUNCTION public.generate_series_occurrences(
  p_series_id uuid,
  p_horizon_days integer DEFAULT 180
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_series public.agency_task_series%ROWTYPE;
  v_cursor date;
  v_task_date date;
  v_limit date;
  v_week_end date;
  v_count integer := 0;
  v_dow integer;
  v_use_weekdays boolean;
  v_new_task_id uuid;
  v_checklist jsonb;
  v_assigned uuid;
BEGIN
  SELECT * INTO v_series FROM public.agency_task_series WHERE id = p_series_id;
  IF NOT FOUND OR NOT v_series.active OR v_series.auto_distribute THEN
    RETURN 0;
  END IF;

  v_use_weekdays := v_series.recurrence_type = 'semanal'
                    AND v_series.weekdays IS NOT NULL
                    AND array_length(v_series.weekdays, 1) > 0;

  IF v_series.last_generated_until IS NULL THEN
    v_cursor := v_series.start_date;
  ELSE
    v_cursor := v_series.last_generated_until;
    IF v_use_weekdays THEN
      v_cursor := v_cursor + INTERVAL '1 day';
    ELSE
      CASE v_series.recurrence_type
        WHEN 'diaria' THEN v_cursor := v_cursor + INTERVAL '1 day';
        WHEN 'semanal' THEN v_cursor := v_cursor + INTERVAL '7 days';
        WHEN 'quinzenal' THEN v_cursor := v_cursor + INTERVAL '14 days';
        WHEN 'mensal' THEN v_cursor := v_cursor + INTERVAL '1 month';
        WHEN 'trimestral' THEN v_cursor := v_cursor + INTERVAL '3 months';
      END CASE;
    END IF;
  END IF;

  -- (1) Horizonte = fim da semana ISO atual (segunda a domingo), nunca mais que isso.
  v_week_end := (date_trunc('week', CURRENT_DATE) + INTERVAL '6 days')::date;
  v_limit := LEAST(v_series.end_date, v_week_end);

  v_checklist := NULL;
  IF v_series.template_item_id IS NOT NULL THEN
    SELECT checklist INTO v_checklist
    FROM public.agency_task_template_items
    WHERE id = v_series.template_item_id;
  END IF;

  WHILE v_cursor <= v_limit LOOP
    IF v_use_weekdays THEN
      v_dow := EXTRACT(DOW FROM v_cursor);
      IF NOT (v_dow = ANY(v_series.weekdays)) THEN
        v_cursor := v_cursor + INTERVAL '1 day';
        CONTINUE;
      END IF;
    ELSIF v_series.business_days_only AND v_series.recurrence_type IN ('diaria','semanal') THEN
      v_dow := EXTRACT(DOW FROM v_cursor);
      IF v_dow = 0 OR v_dow = 6 THEN
        v_cursor := v_cursor + INTERVAL '1 day';
        CONTINUE;
      END IF;
    END IF;

    -- (3) dia fixo mensal/trimestral em fim de semana -> card nasce no próximo dia útil
    -- (o cursor que avança pro próximo período continua usando v_cursor, não v_task_date).
    v_task_date := v_cursor;
    IF v_series.recurrence_type IN ('mensal','trimestral') THEN
      v_dow := EXTRACT(DOW FROM v_task_date);
      IF v_dow = 6 THEN v_task_date := v_task_date + 2;
      ELSIF v_dow = 0 THEN v_task_date := v_task_date + 1;
      END IF;
    END IF;

    -- (2) responsável sempre lido ao vivo do cadastro do cliente, se a série tiver papel.
    v_assigned := v_series.assigned_to_staff_id;
    IF v_series.responsible_role IS NOT NULL AND v_series.account_id IS NOT NULL THEN
      SELECT CASE v_series.responsible_role
               WHEN 'sm' THEN sm_responsible_id
               WHEN 'vm' THEN vm_responsible_id
               WHEN 'tp' THEN tp_responsible_id
               WHEN 'cs' THEN cs_responsible_id
               WHEN 'pm' THEN pm_responsible_id
               WHEN 'cardapio' THEN cardapio_responsible_id
             END
        INTO v_assigned
        FROM public.agency_clients WHERE account_id = v_series.account_id;
    END IF;

    BEGIN
      INSERT INTO public.agency_tasks (
        title, description, account_id, assigned_to_staff_id, responsible_role,
        area, priority, status, start_date, due_date,
        recurrence, series_id, occurrence_date,
        observations, external_links, drive_url, template_id, created_by
      ) VALUES (
        v_series.title, v_series.description, v_series.account_id, v_assigned, v_series.responsible_role,
        v_series.area, v_series.priority, 'a_fazer', v_task_date, v_task_date,
        v_series.recurrence_type::task_recurrence, v_series.id, v_cursor,
        v_series.observations, v_series.external_links, v_series.drive_url, v_series.template_id, v_series.created_by
      )
      RETURNING id INTO v_new_task_id;
      v_count := v_count + 1;

      IF v_checklist IS NOT NULL AND jsonb_array_length(v_checklist) > 0 THEN
        INSERT INTO public.agency_task_checklist (task_id, label, order_index)
        SELECT v_new_task_id,
               COALESCE(elem->>'label', ''),
               (ord - 1)::int
        FROM jsonb_array_elements(v_checklist) WITH ORDINALITY AS t(elem, ord)
        WHERE COALESCE(elem->>'label', '') <> '';
      END IF;
    EXCEPTION WHEN unique_violation THEN
      NULL;
    END;

    UPDATE public.agency_task_series
       SET last_generated_until = v_cursor
     WHERE id = v_series.id;

    IF v_use_weekdays THEN
      v_cursor := v_cursor + INTERVAL '1 day';
    ELSE
      CASE v_series.recurrence_type
        WHEN 'diaria' THEN v_cursor := v_cursor + INTERVAL '1 day';
        WHEN 'semanal' THEN v_cursor := v_cursor + INTERVAL '7 days';
        WHEN 'quinzenal' THEN v_cursor := v_cursor + INTERVAL '14 days';
        WHEN 'mensal' THEN v_cursor := v_cursor + INTERVAL '1 month';
        WHEN 'trimestral' THEN v_cursor := v_cursor + INTERVAL '3 months';
      END CASE;
    END IF;
  END LOOP;

  IF (SELECT last_generated_until FROM public.agency_task_series WHERE id = v_series.id) >= v_series.end_date THEN
    UPDATE public.agency_task_series SET active = false WHERE id = v_series.id;
  END IF;

  RETURN v_count;
END;
$$;

-- Responsável sempre vem do cadastro do cliente: ao mudar sm/vm/tp/cs/pm/cardapio
-- _responsible_id, reatribui em cascata as séries ativas e os cards abertos daquele
-- papel. generate_series_occurrences acima já relê ao vivo pra cards futuros; isso
-- cobre os cards que já existem.
CREATE OR REPLACE FUNCTION public.sync_responsible_role_reassignment()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_role text;
  v_new_staff uuid;
BEGIN
  FOR v_role, v_new_staff IN
    SELECT * FROM (VALUES
      ('sm', NEW.sm_responsible_id),
      ('vm', NEW.vm_responsible_id),
      ('tp', NEW.tp_responsible_id),
      ('cs', NEW.cs_responsible_id),
      ('pm', NEW.pm_responsible_id),
      ('cardapio', NEW.cardapio_responsible_id)
    ) AS t(role, staff_id)
  LOOP
    CONTINUE WHEN NEW.account_id IS NULL;
    CONTINUE WHEN (CASE v_role
      WHEN 'sm' THEN OLD.sm_responsible_id IS NOT DISTINCT FROM NEW.sm_responsible_id
      WHEN 'vm' THEN OLD.vm_responsible_id IS NOT DISTINCT FROM NEW.vm_responsible_id
      WHEN 'tp' THEN OLD.tp_responsible_id IS NOT DISTINCT FROM NEW.tp_responsible_id
      WHEN 'cs' THEN OLD.cs_responsible_id IS NOT DISTINCT FROM NEW.cs_responsible_id
      WHEN 'pm' THEN OLD.pm_responsible_id IS NOT DISTINCT FROM NEW.pm_responsible_id
      WHEN 'cardapio' THEN OLD.cardapio_responsible_id IS NOT DISTINCT FROM NEW.cardapio_responsible_id
    END);

    UPDATE public.agency_task_series
       SET assigned_to_staff_id = v_new_staff
     WHERE account_id = NEW.account_id AND responsible_role = v_role AND active;

    UPDATE public.agency_tasks
       SET assigned_to_staff_id = v_new_staff
     WHERE account_id = NEW.account_id AND responsible_role = v_role
       AND status <> 'concluido' AND NOT archived;
  END LOOP;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_responsible_role_reassignment ON public.agency_clients;
CREATE TRIGGER trg_sync_responsible_role_reassignment
  AFTER UPDATE OF sm_responsible_id, vm_responsible_id, tp_responsible_id,
                   cs_responsible_id, pm_responsible_id, cardapio_responsible_id
  ON public.agency_clients
  FOR EACH ROW EXECUTE FUNCTION public.sync_responsible_role_reassignment();

-- Cliente cancelado: para a geração (desativa séries) e arquiva cards abertos na hora.
CREATE OR REPLACE FUNCTION public.sync_cancelled_client_tasks()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'cancelado' AND OLD.status IS DISTINCT FROM 'cancelado' AND NEW.account_id IS NOT NULL THEN
    UPDATE public.agency_task_series SET active = false WHERE account_id = NEW.account_id AND active;
    UPDATE public.agency_tasks
       SET archived = true, archived_at = now()
     WHERE account_id = NEW.account_id AND status <> 'concluido' AND NOT archived;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_cancelled_client_tasks ON public.agency_clients;
CREATE TRIGGER trg_sync_cancelled_client_tasks
  AFTER UPDATE OF status ON public.agency_clients
  FOR EACH ROW EXECUTE FUNCTION public.sync_cancelled_client_tasks();

-- Atraso acumulado de entregas semanais (Social Media/Video Maker), calculado ao vivo
-- a partir de social_posts — sem tabela/job novo. Meta semanal = ceil(mensal/4).
-- Compensação FIFO: semana que entrega mais que a meta abate o déficit mais antigo.
CREATE OR REPLACE FUNCTION public.get_content_delivery_backlog(p_account_id uuid)
RETURNS TABLE(tipo text, meta_semanal integer, entregue_semana_atual integer, atraso_acumulado integer)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_client record;
  v_week_start date;
  v_today_week_start date;
  v_deficit_criativos integer := 0;
  v_deficit_videos integer := 0;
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
  v_week_start := date_trunc('week', GREATEST(v_client.start_date, CURRENT_DATE - INTERVAL '26 weeks'))::date;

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

  IF v_client.has_social_media THEN
    RETURN QUERY SELECT 'criativos'::text, v_meta_criativos, v_entregue_criativos, v_deficit_criativos;
  END IF;
  IF v_client.has_video_maker THEN
    RETURN QUERY SELECT 'videos'::text, v_meta_videos, v_entregue_videos, v_deficit_videos;
  END IF;
END;
$$;
