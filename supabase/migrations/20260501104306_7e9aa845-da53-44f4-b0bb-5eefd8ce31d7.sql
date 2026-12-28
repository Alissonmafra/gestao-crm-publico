-- 1) Adicionar coluna weekdays
ALTER TABLE public.agency_task_series
  ADD COLUMN IF NOT EXISTS weekdays integer[];

ALTER TABLE public.agency_task_template_items
  ADD COLUMN IF NOT EXISTS weekdays integer[];

-- 2) Atualizar a função de geração para suportar weekdays no caso semanal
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
  v_limit date;
  v_count integer := 0;
  v_dow integer;
  v_use_weekdays boolean;
BEGIN
  SELECT * INTO v_series FROM public.agency_task_series WHERE id = p_series_id;
  IF NOT FOUND OR NOT v_series.active THEN
    RETURN 0;
  END IF;

  v_use_weekdays := v_series.recurrence_type = 'semanal'
                    AND v_series.weekdays IS NOT NULL
                    AND array_length(v_series.weekdays, 1) > 0;

  -- Cursor inicial
  IF v_series.last_generated_until IS NULL THEN
    v_cursor := v_series.start_date;
  ELSE
    v_cursor := v_series.last_generated_until;
    IF v_use_weekdays THEN
      -- avança 1 dia a partir do último gerado
      v_cursor := v_cursor + INTERVAL '1 day';
    ELSE
      CASE v_series.recurrence_type
        WHEN 'diaria' THEN v_cursor := v_cursor + INTERVAL '1 day';
        WHEN 'semanal' THEN v_cursor := v_cursor + INTERVAL '7 days';
        WHEN 'quinzenal' THEN v_cursor := v_cursor + INTERVAL '14 days';
        WHEN 'mensal' THEN v_cursor := v_cursor + INTERVAL '1 month';
      END CASE;
    END IF;
  END IF;

  v_limit := LEAST(v_series.end_date, (CURRENT_DATE + (p_horizon_days || ' days')::interval)::date);

  WHILE v_cursor <= v_limit LOOP
    -- Para weekdays semanal: pula se DOW não está no array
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

    BEGIN
      INSERT INTO public.agency_tasks (
        title, description, account_id, assigned_to_staff_id,
        area, priority, status, start_date, due_date,
        recurrence, series_id, occurrence_date,
        observations, external_links, template_id, created_by
      ) VALUES (
        v_series.title, v_series.description, v_series.account_id, v_series.assigned_to_staff_id,
        v_series.area, v_series.priority, 'a_fazer', v_cursor, v_cursor,
        v_series.recurrence_type::task_recurrence, v_series.id, v_cursor,
        v_series.observations, v_series.external_links, v_series.template_id, v_series.created_by
      );
      v_count := v_count + 1;
    EXCEPTION WHEN unique_violation THEN
      NULL;
    END;

    UPDATE public.agency_task_series
       SET last_generated_until = v_cursor
     WHERE id = v_series.id;

    -- Próximo passo
    IF v_use_weekdays THEN
      v_cursor := v_cursor + INTERVAL '1 day';
    ELSE
      CASE v_series.recurrence_type
        WHEN 'diaria' THEN v_cursor := v_cursor + INTERVAL '1 day';
        WHEN 'semanal' THEN v_cursor := v_cursor + INTERVAL '7 days';
        WHEN 'quinzenal' THEN v_cursor := v_cursor + INTERVAL '14 days';
        WHEN 'mensal' THEN v_cursor := v_cursor + INTERVAL '1 month';
      END CASE;
    END IF;
  END LOOP;

  IF (SELECT last_generated_until FROM public.agency_task_series WHERE id = v_series.id) >= v_series.end_date THEN
    UPDATE public.agency_task_series SET active = false WHERE id = v_series.id;
  END IF;

  RETURN v_count;
END;
$$;