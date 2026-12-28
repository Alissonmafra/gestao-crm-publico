
-- Nova tabela de séries de tarefas recorrentes
CREATE TABLE public.agency_task_series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  assigned_to_staff_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  area task_area NOT NULL DEFAULT 'administrativo',
  priority task_priority NOT NULL DEFAULT 'media',
  recurrence_type text NOT NULL CHECK (recurrence_type IN ('diaria','semanal','quinzenal','mensal')),
  business_days_only boolean NOT NULL DEFAULT false,
  start_date date NOT NULL,
  end_date date NOT NULL,
  end_source text NOT NULL DEFAULT 'manual' CHECK (end_source IN ('contract','manual')),
  active boolean NOT NULL DEFAULT true,
  last_generated_until date,
  observations text,
  external_links text[],
  template_id uuid,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_task_series ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members manage series"
ON public.agency_task_series
FOR ALL
TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

CREATE TRIGGER trg_agency_task_series_updated_at
BEFORE UPDATE ON public.agency_task_series
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_agency_task_series_active ON public.agency_task_series(active) WHERE active = true;
CREATE INDEX idx_agency_task_series_account ON public.agency_task_series(account_id);

-- Adicionar colunas em agency_tasks
ALTER TABLE public.agency_tasks
  ADD COLUMN series_id uuid REFERENCES public.agency_task_series(id) ON DELETE SET NULL,
  ADD COLUMN occurrence_date date;

CREATE UNIQUE INDEX idx_agency_tasks_series_occurrence
  ON public.agency_tasks(series_id, occurrence_date)
  WHERE series_id IS NOT NULL;

CREATE INDEX idx_agency_tasks_series ON public.agency_tasks(series_id) WHERE series_id IS NOT NULL;

-- Função para gerar ocorrências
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
  v_step_done boolean;
BEGIN
  SELECT * INTO v_series FROM public.agency_task_series WHERE id = p_series_id;
  IF NOT FOUND OR NOT v_series.active THEN
    RETURN 0;
  END IF;

  -- Cursor: maior entre start_date e (last_generated_until + 1 step)
  IF v_series.last_generated_until IS NULL THEN
    v_cursor := v_series.start_date;
  ELSE
    -- Avança um passo a partir do último
    v_cursor := v_series.last_generated_until;
    CASE v_series.recurrence_type
      WHEN 'diaria' THEN v_cursor := v_cursor + INTERVAL '1 day';
      WHEN 'semanal' THEN v_cursor := v_cursor + INTERVAL '7 days';
      WHEN 'quinzenal' THEN v_cursor := v_cursor + INTERVAL '14 days';
      WHEN 'mensal' THEN v_cursor := v_cursor + INTERVAL '1 month';
    END CASE;
  END IF;

  v_limit := LEAST(v_series.end_date, (CURRENT_DATE + (p_horizon_days || ' days')::interval)::date);

  WHILE v_cursor <= v_limit LOOP
    v_step_done := false;

    -- Pular fins de semana se business_days_only
    IF v_series.business_days_only AND v_series.recurrence_type = 'diaria' THEN
      v_dow := EXTRACT(DOW FROM v_cursor); -- 0=domingo, 6=sábado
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
      -- Já existe ocorrência nesse dia, pula
      NULL;
    END;

    UPDATE public.agency_task_series
       SET last_generated_until = v_cursor
     WHERE id = v_series.id;

    -- Próximo passo
    CASE v_series.recurrence_type
      WHEN 'diaria' THEN v_cursor := v_cursor + INTERVAL '1 day';
      WHEN 'semanal' THEN v_cursor := v_cursor + INTERVAL '7 days';
      WHEN 'quinzenal' THEN v_cursor := v_cursor + INTERVAL '14 days';
      WHEN 'mensal' THEN v_cursor := v_cursor + INTERVAL '1 month';
    END CASE;
  END LOOP;

  -- Desativa se completou
  IF (SELECT last_generated_until FROM public.agency_task_series WHERE id = v_series.id) >= v_series.end_date THEN
    UPDATE public.agency_task_series SET active = false WHERE id = v_series.id;
  END IF;

  RETURN v_count;
END;
$$;
