-- Generaliza generate_series_occurrences com 2 recursos novos (reaproveitáveis por
-- qualquer setor, não amarrados ao Cardápio Digital):
--   1. monday_note: se a série tiver essa nota e o card cair numa segunda, o título
--      ganha o sufixo "— <nota>".
--   2. checklist_per_channel: cada linha do checklist vira uma linha por canal ativo do
--      cliente (iFood/99Food/Keeta/Cardápio Próprio), em vez de uma linha fixa.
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
  v_title text;
  v_channels text[];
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

  v_week_end := (date_trunc('week', CURRENT_DATE) + INTERVAL '6 days')::date;
  v_limit := LEAST(v_series.end_date, v_week_end);

  v_checklist := NULL;
  IF v_series.template_item_id IS NOT NULL THEN
    SELECT checklist INTO v_checklist
    FROM public.agency_task_template_items
    WHERE id = v_series.template_item_id;
  END IF;

  v_channels := NULL;
  IF v_series.checklist_per_channel AND v_series.account_id IS NOT NULL THEN
    SELECT array_remove(ARRAY[
      CASE WHEN has_ifood THEN 'iFood' END,
      CASE WHEN has_99food THEN '99Food' END,
      CASE WHEN has_keeta THEN 'Keeta' END,
      CASE WHEN has_own_menu_channel THEN 'Cardápio Próprio' END
    ], NULL) INTO v_channels
    FROM public.agency_clients WHERE account_id = v_series.account_id;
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

    v_task_date := v_cursor;
    IF v_series.recurrence_type IN ('mensal','trimestral') THEN
      v_dow := EXTRACT(DOW FROM v_task_date);
      IF v_dow = 6 THEN v_task_date := v_task_date + 2;
      ELSIF v_dow = 0 THEN v_task_date := v_task_date + 1;
      END IF;
    END IF;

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

    v_title := v_series.title;
    IF v_series.monday_note IS NOT NULL AND EXTRACT(DOW FROM v_task_date) = 1 THEN
      v_title := v_title || ' — ' || v_series.monday_note;
    END IF;

    BEGIN
      INSERT INTO public.agency_tasks (
        title, description, account_id, assigned_to_staff_id, responsible_role,
        area, priority, status, start_date, due_date,
        recurrence, series_id, occurrence_date,
        observations, external_links, drive_url, template_id, created_by
      ) VALUES (
        v_title, v_series.description, v_series.account_id, v_assigned, v_series.responsible_role,
        v_series.area, v_series.priority, 'a_fazer', v_task_date, v_task_date,
        v_series.recurrence_type::task_recurrence, v_series.id, v_cursor,
        v_series.observations, v_series.external_links, v_series.drive_url, v_series.template_id, v_series.created_by
      )
      RETURNING id INTO v_new_task_id;
      v_count := v_count + 1;

      IF v_checklist IS NOT NULL AND jsonb_array_length(v_checklist) > 0 THEN
        IF v_series.checklist_per_channel AND v_channels IS NOT NULL AND array_length(v_channels, 1) > 0 THEN
          INSERT INTO public.agency_task_checklist (task_id, label, order_index)
          SELECT v_new_task_id,
                 COALESCE(elem->>'label', '') || ' — ' || ch,
                 (ord - 1) * array_length(v_channels, 1) + chi - 1
          FROM jsonb_array_elements(v_checklist) WITH ORDINALITY AS t(elem, ord)
          CROSS JOIN LATERAL unnest(v_channels) WITH ORDINALITY AS c(ch, chi)
          WHERE COALESCE(elem->>'label', '') <> '';
        ELSE
          INSERT INTO public.agency_task_checklist (task_id, label, order_index)
          SELECT v_new_task_id,
                 COALESCE(elem->>'label', ''),
                 (ord - 1)::int
          FROM jsonb_array_elements(v_checklist) WITH ORDINALITY AS t(elem, ord)
          WHERE COALESCE(elem->>'label', '') <> '';
        END IF;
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
