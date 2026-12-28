-- Novas permissões por conta/cliente
ALTER TABLE public.staff_client_permissions
  ADD COLUMN IF NOT EXISTS can_view_pipelines boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_create_pipelines boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_edit_pipelines boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_delete_pipelines boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS can_move_leads boolean DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_transfer_leads_between_pipelines boolean DEFAULT false;

-- Compatibilidade: quem já configurava funil ganha gestão de funis
UPDATE public.staff_client_permissions
SET can_create_pipelines = true,
    can_edit_pipelines = true,
    can_transfer_leads_between_pipelines = true
WHERE COALESCE(can_funnel_config, false) = true;

UPDATE public.staff_client_permissions
SET can_view_pipelines = COALESCE(can_kanban, false) OR COALESCE(can_leads, false),
    can_move_leads = COALESCE(can_kanban, false)
WHERE can_view_pipelines IS NULL OR can_move_leads IS NULL OR true;

-- Expor as novas permissões
DROP FUNCTION IF EXISTS public.get_staff_permissions(uuid);
CREATE FUNCTION public.get_staff_permissions(p_account_id uuid)
RETURNS TABLE(
  is_agency_staff boolean, staff_role text, can_dashboard boolean, can_leads boolean,
  can_kanban boolean, can_whatsapp boolean, can_campaigns boolean, can_calendar boolean,
  can_files boolean, can_funnel_config boolean, can_team boolean,
  can_view_pipelines boolean, can_create_pipelines boolean, can_edit_pipelines boolean,
  can_delete_pipelines boolean, can_move_leads boolean, can_transfer_leads_between_pipelines boolean
)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_staff_id uuid;
  v_staff_role text;
BEGIN
  SELECT as2.id, as2.role INTO v_staff_id, v_staff_role
  FROM agency_staff as2
  WHERE as2.user_id = auth.uid() AND as2.is_active = true;

  IF v_staff_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::text, NULL::boolean, NULL::boolean, NULL::boolean,
                        NULL::boolean, NULL::boolean, NULL::boolean,
                        NULL::boolean, NULL::boolean, NULL::boolean,
                        NULL::boolean, NULL::boolean, NULL::boolean,
                        NULL::boolean, NULL::boolean, NULL::boolean;
    RETURN;
  END IF;

  IF v_staff_role IN ('owner', 'admin') THEN
    RETURN QUERY SELECT true, v_staff_role, true, true, true, true, true, true, true, true, true,
                        true, true, true, true, true, true;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT true, v_staff_role,
         COALESCE(scp.can_dashboard, false),
         COALESCE(scp.can_leads, false),
         COALESCE(scp.can_kanban, false),
         COALESCE(scp.can_whatsapp, false),
         COALESCE(scp.can_campaigns, false),
         COALESCE(scp.can_calendar, false),
         COALESCE(scp.can_files, false),
         COALESCE(scp.can_funnel_config, false),
         COALESCE(scp.can_team, false),
         COALESCE(scp.can_view_pipelines, false),
         COALESCE(scp.can_create_pipelines, false),
         COALESCE(scp.can_edit_pipelines, false),
         COALESCE(scp.can_delete_pipelines, false),
         COALESCE(scp.can_move_leads, false),
         COALESCE(scp.can_transfer_leads_between_pipelines, false)
  FROM staff_client_permissions scp
  WHERE scp.staff_id = v_staff_id AND scp.account_id = p_account_id;
END;
$$;

-- Destino de leads nas integrações
ALTER TABLE public.lead_capture_webhooks
  ADD COLUMN IF NOT EXISTS target_pipeline_id uuid REFERENCES public.pipelines(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS target_stage_id uuid REFERENCES public.pipeline_stages(id) ON DELETE SET NULL;

-- Estrutura para automações futuras por funil
CREATE TABLE IF NOT EXISTS public.pipeline_automations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  pipeline_id uuid NOT NULL REFERENCES public.pipelines(id) ON DELETE CASCADE,
  stage_id uuid REFERENCES public.pipeline_stages(id) ON DELETE CASCADE,
  trigger_event text NOT NULL DEFAULT 'stage_entered',
  action_type text NOT NULL,
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pipeline_automations TO authenticated;
GRANT ALL ON public.pipeline_automations TO service_role;

ALTER TABLE public.pipeline_automations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Account members view automations"
ON public.pipeline_automations FOR SELECT TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Account members insert automations"
ON public.pipeline_automations FOR INSERT TO authenticated
WITH CHECK (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Account members update automations"
ON public.pipeline_automations FOR UPDATE TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Account members delete automations"
ON public.pipeline_automations FOR DELETE TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE TRIGGER trg_pipeline_automations_updated_at
BEFORE UPDATE ON public.pipeline_automations
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_pipeline_automations_scope
ON public.pipeline_automations(account_id, pipeline_id, stage_id);

-- Funções internas de trigger não devem ser chamáveis pela API
REVOKE EXECUTE ON FUNCTION public.sync_lead_pipeline() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_lead_pipeline_move() FROM anon, authenticated;