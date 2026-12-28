CREATE OR REPLACE FUNCTION public.create_default_pipeline_stages(p_account_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_pipeline_id uuid;
BEGIN
  SELECT id INTO v_pipeline_id
  FROM public.pipelines
  WHERE account_id = p_account_id AND is_active = true
  ORDER BY is_default DESC, created_at ASC
  LIMIT 1;

  IF v_pipeline_id IS NULL THEN
    INSERT INTO public.pipelines (account_id, name, is_default, is_active)
    VALUES (p_account_id, 'Funil de Vendas', true, true)
    RETURNING id INTO v_pipeline_id;
  END IF;

  IF EXISTS (SELECT 1 FROM public.pipeline_stages WHERE pipeline_id = v_pipeline_id) THEN
    RETURN;
  END IF;

  INSERT INTO public.pipeline_stages (account_id, pipeline_id, name, order_index, color, stage_type)
  VALUES
    (p_account_id, v_pipeline_id, 'Novo Lead',   0, '#2563eb', 'normal'),
    (p_account_id, v_pipeline_id, 'Qualificado', 1, '#8b5cf6', 'normal'),
    (p_account_id, v_pipeline_id, 'Proposta',    2, '#e11d48', 'normal'),
    (p_account_id, v_pipeline_id, 'Negociação',  3, '#f97316', 'normal'),
    (p_account_id, v_pipeline_id, 'Ganho',       4, '#16a34a', 'ganho'),
    (p_account_id, v_pipeline_id, 'Perdido',     5, '#ef4444', 'perdido');
END;
$function$;