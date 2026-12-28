DO $$
DECLARE
  v_series record;
BEGIN
  UPDATE public.agency_task_series s
     SET template_id = NULL,
         template_item_id = NULL,
         updated_at = now()
   WHERE (s.template_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.agency_task_templates tpl WHERE tpl.id = s.template_id
         ))
      OR (s.template_item_id IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM public.agency_task_template_items item WHERE item.id = s.template_item_id
         ));

  WITH ranked AS (
    SELECT id,
           row_number() OVER (
             PARTITION BY account_id, template_id, template_item_id
             ORDER BY created_at DESC, id DESC
           ) AS occurrence_rank
      FROM public.agency_task_series
     WHERE end_date IS NOT NULL
       AND end_date < start_date
       AND NOT EXISTS (
         SELECT 1 FROM public.agency_tasks t WHERE t.series_id = agency_task_series.id
       )
  )
  UPDATE public.agency_task_series s
     SET active = false,
         updated_at = now()
    FROM ranked r
   WHERE s.id = r.id
     AND r.occurrence_rank > 1;

  FOR v_series IN
    UPDATE public.agency_task_series
       SET end_date = (start_date + INTERVAL '12 months')::date,
           updated_at = now()
     WHERE end_date IS NOT NULL
       AND end_date < start_date
       AND active = true
     RETURNING id
  LOOP
    PERFORM public.generate_series_occurrences(v_series.id, 180);
  END LOOP;

  UPDATE public.agency_task_series
     SET end_date = (start_date + INTERVAL '12 months')::date,
         updated_at = now()
   WHERE end_date IS NOT NULL
     AND end_date < start_date;
END
$$;

ALTER TABLE public.agency_task_series
  DROP CONSTRAINT IF EXISTS agency_task_series_valid_date_range;

ALTER TABLE public.agency_task_series
  ADD CONSTRAINT agency_task_series_valid_date_range
  CHECK (end_date IS NULL OR end_date >= start_date);