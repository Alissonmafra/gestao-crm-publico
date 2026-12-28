
-- 1) Coluna para guardar o item de template que originou a série
ALTER TABLE public.agency_task_series
  ADD COLUMN IF NOT EXISTS template_item_id uuid REFERENCES public.agency_task_template_items(id) ON DELETE SET NULL;

-- 2) Backfill: tenta casar séries existentes com o item correspondente do template
UPDATE public.agency_task_series s
SET template_item_id = ti.id
FROM public.agency_task_template_items ti
WHERE s.template_item_id IS NULL
  AND s.template_id IS NOT NULL
  AND ti.template_id = s.template_id
  AND ti.title = s.title;

-- 3) Atualiza a função para copiar checklist do template_item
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
  v_new_task_id uuid;
  v_checklist jsonb;
BEGIN
  SELECT * INTO v_series FROM public.agency_task_series WHERE id = p_series_id;
  IF NOT FOUND OR NOT v_series.active THEN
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
      END CASE;
    END IF;
  END IF;

  v_limit := LEAST(v_series.end_date, (CURRENT_DATE + (p_horizon_days || ' days')::interval)::date);

  -- Pré-carrega checklist do template_item, se houver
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
      )
      RETURNING id INTO v_new_task_id;
      v_count := v_count + 1;

      -- Copia checklist do template_item para a nova tarefa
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
      END CASE;
    END IF;
  END LOOP;

  IF (SELECT last_generated_until FROM public.agency_task_series WHERE id = v_series.id) >= v_series.end_date THEN
    UPDATE public.agency_task_series SET active = false WHERE id = v_series.id;
  END IF;

  RETURN v_count;
END;
$$;

-- 4) Backfill checklist em tarefas já geradas que ainda não têm checklist
INSERT INTO public.agency_task_checklist (task_id, label, order_index)
SELECT t.id,
       COALESCE(elem->>'label', ''),
       (ord - 1)::int
FROM public.agency_tasks t
JOIN public.agency_task_series s ON s.id = t.series_id
JOIN public.agency_task_template_items ti ON ti.id = s.template_item_id
CROSS JOIN LATERAL jsonb_array_elements(ti.checklist) WITH ORDINALITY AS x(elem, ord)
WHERE t.series_id IS NOT NULL
  AND COALESCE(elem->>'label', '') <> ''
  AND NOT EXISTS (
    SELECT 1 FROM public.agency_task_checklist c WHERE c.task_id = t.id
  );
