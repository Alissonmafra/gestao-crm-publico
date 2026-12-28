
CREATE OR REPLACE FUNCTION public.create_account_and_assign_series(
  p_series_id uuid,
  p_new_name text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_account_id uuid;
  v_slug text;
  v_norm text;
BEGIN
  SELECT role INTO v_role FROM public.agency_staff
   WHERE user_id = auth.uid() AND is_active = true LIMIT 1;
  IF v_role IS NULL OR v_role NOT IN ('owner','admin') THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  IF p_new_name IS NULL OR length(trim(p_new_name)) < 2 THEN
    RAISE EXCEPTION 'Nome inválido';
  END IF;

  v_norm := public._norm_name(p_new_name);

  -- Reaproveita account existente com nome equivalente, se houver
  SELECT id INTO v_account_id FROM public.accounts
   WHERE public._norm_name(name) = v_norm LIMIT 1;

  IF v_account_id IS NULL THEN
    v_slug := regexp_replace(v_norm, '[^a-z0-9]+', '-', 'g')
              || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,6);
    INSERT INTO public.accounts (name, slug)
    VALUES (trim(p_new_name), v_slug)
    RETURNING id INTO v_account_id;
  END IF;

  -- Garante linha em agency_clients (trigger ensure_agency_client_account preenche account_id)
  IF NOT EXISTS (SELECT 1 FROM public.agency_clients WHERE account_id = v_account_id) THEN
    INSERT INTO public.agency_clients (name, status, account_id)
    VALUES (trim(p_new_name), 'ativo', v_account_id);
  END IF;

  UPDATE public.agency_task_series
     SET account_id = v_account_id, updated_at = now()
   WHERE id = p_series_id;

  UPDATE public.agency_tasks
     SET account_id = v_account_id, updated_at = now()
   WHERE series_id = p_series_id
     AND account_id IS NULL
     AND status <> 'concluido';

  RETURN v_account_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_account_and_assign_series(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_account_and_assign_series(uuid, text) TO authenticated;
