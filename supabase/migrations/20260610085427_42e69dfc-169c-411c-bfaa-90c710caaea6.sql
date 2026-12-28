
CREATE OR REPLACE FUNCTION public.add_checklist_item_to_series(p_series_id uuid, p_label text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer;
  v_order bigint;
BEGIN
  IF NOT public.is_agency_member() THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  IF p_label IS NULL OR length(trim(p_label)) = 0 THEN
    RAISE EXCEPTION 'Label vazio';
  END IF;

  v_order := (extract(epoch from now()) * 1000)::bigint;

  INSERT INTO public.agency_task_checklist (task_id, label, order_index)
  SELECT t.id, p_label, v_order
  FROM public.agency_tasks t
  WHERE t.series_id = p_series_id;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.add_checklist_item_to_series(uuid, text) TO authenticated;
