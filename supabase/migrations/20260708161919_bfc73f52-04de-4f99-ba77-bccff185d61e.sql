
CREATE OR REPLACE FUNCTION public.set_series_account(p_series_id uuid, p_account_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_count integer;
BEGIN
  SELECT role INTO v_role FROM public.agency_staff
   WHERE user_id = auth.uid() AND is_active = true LIMIT 1;
  IF v_role IS NULL OR v_role NOT IN ('owner','admin') THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  IF p_account_id IS NULL THEN
    RAISE EXCEPTION 'Cliente obrigatório';
  END IF;

  UPDATE public.agency_task_series
     SET account_id = p_account_id, updated_at = now()
   WHERE id = p_series_id;

  UPDATE public.agency_tasks
     SET account_id = p_account_id, updated_at = now()
   WHERE series_id = p_series_id
     AND account_id IS NULL
     AND status <> 'concluido';
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.set_series_account(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_series_account(uuid, uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.set_task_account(p_task_id uuid, p_account_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
BEGIN
  SELECT role INTO v_role FROM public.agency_staff
   WHERE user_id = auth.uid() AND is_active = true LIMIT 1;
  IF v_role IS NULL OR v_role NOT IN ('owner','admin') THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  IF p_account_id IS NULL THEN
    RAISE EXCEPTION 'Cliente obrigatório';
  END IF;

  UPDATE public.agency_tasks
     SET account_id = p_account_id, updated_at = now()
   WHERE id = p_task_id;
END;
$$;

REVOKE ALL ON FUNCTION public.set_task_account(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_task_account(uuid, uuid) TO authenticated;
