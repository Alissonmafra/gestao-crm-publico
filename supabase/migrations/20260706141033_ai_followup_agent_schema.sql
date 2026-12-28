-- Agente de IA Comercial: cadências de follow-up, inscrições, configuração por conta e fila de email

-- =====================================================
-- TEMPLATES DE CADÊNCIA
-- =====================================================
CREATE TABLE public.ai_followup_cadence_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid REFERENCES public.accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_ai_followup_templates_account ON public.ai_followup_cadence_templates(account_id);

CREATE TRIGGER trg_ai_followup_templates_updated_at
BEFORE UPDATE ON public.ai_followup_cadence_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.ai_followup_cadence_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.ai_followup_cadence_templates(id) ON DELETE CASCADE,
  step_order int NOT NULL,
  channel text NOT NULL CHECK (channel IN ('whatsapp','email','cold_call')),
  delay_hours int NOT NULL DEFAULT 0,
  objective text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (template_id, step_order)
);

CREATE INDEX idx_ai_followup_steps_template ON public.ai_followup_cadence_steps(template_id);

-- =====================================================
-- INSCRIÇÃO DO LEAD NUMA CADÊNCIA
-- =====================================================
CREATE TABLE public.lead_followup_enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  template_id uuid REFERENCES public.ai_followup_cadence_templates(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused','completed','stopped')),
  current_step int NOT NULL DEFAULT 0,
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  enrolled_by uuid,
  stopped_at timestamptz,
  stopped_reason text CHECK (stopped_reason IN ('stage_changed','manual','opt_out','completed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_lead_followup_enrollments_lead ON public.lead_followup_enrollments(lead_id);
CREATE INDEX idx_lead_followup_enrollments_account ON public.lead_followup_enrollments(account_id);
-- Apenas uma inscrição ativa por lead
CREATE UNIQUE INDEX idx_lead_followup_enrollments_one_active ON public.lead_followup_enrollments(lead_id) WHERE status = 'active';

CREATE TRIGGER trg_lead_followup_enrollments_updated_at
BEFORE UPDATE ON public.lead_followup_enrollments
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.lead_followup_enrollment_steps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  enrollment_id uuid NOT NULL REFERENCES public.lead_followup_enrollments(id) ON DELETE CASCADE,
  step_order int NOT NULL,
  channel text NOT NULL CHECK (channel IN ('whatsapp','email','cold_call')),
  objective text,
  scheduled_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','skipped','needs_manual','done')),
  executed_at timestamptz,
  ai_message text,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (enrollment_id, step_order)
);

CREATE INDEX idx_enrollment_steps_pending_due ON public.lead_followup_enrollment_steps(status, scheduled_at) WHERE status = 'pending';
CREATE INDEX idx_enrollment_steps_enrollment ON public.lead_followup_enrollment_steps(enrollment_id);

-- =====================================================
-- CONFIGURAÇÃO DO AGENTE POR CONTA (controle da agência)
-- =====================================================
CREATE TABLE public.ai_followup_account_settings (
  account_id uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  whatsapp_instance_id uuid REFERENCES public.whatsapp_instances(id) ON DELETE SET NULL,
  sender_email text,
  sender_name text,
  business_hours_start time NOT NULL DEFAULT '09:00',
  business_hours_end time NOT NULL DEFAULT '20:00',
  system_prompt_extra text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

CREATE TRIGGER trg_ai_followup_account_settings_updated_at
BEFORE UPDATE ON public.ai_followup_account_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================
-- FILA DE EMAIL DE FOLLOW-UP (envio via Resend)
-- =====================================================
CREATE TABLE public.lead_followup_email_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  enrollment_step_id uuid REFERENCES public.lead_followup_enrollment_steps(id) ON DELETE SET NULL,
  to_email text NOT NULL,
  subject text NOT NULL,
  body_html text NOT NULL,
  body_text text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  attempts int NOT NULL DEFAULT 0,
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_followup_email_queue_pending ON public.lead_followup_email_queue(status, scheduled_at) WHERE status = 'pending';

-- =====================================================
-- Link de lead nas tarefas da agência (handoff de cold call)
-- =====================================================
ALTER TABLE public.agency_tasks ADD COLUMN IF NOT EXISTS lead_id uuid REFERENCES public.leads(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_agency_tasks_lead ON public.agency_tasks(lead_id);

-- =====================================================
-- TRIGGER: parar cadência quando o lead muda de etapa no funil
-- =====================================================
CREATE OR REPLACE FUNCTION public.stop_cadence_on_stage_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_enrollment_ids uuid[];
BEGIN
  SELECT array_agg(id) INTO v_enrollment_ids
  FROM public.lead_followup_enrollments
  WHERE lead_id = NEW.id AND status = 'active';

  IF v_enrollment_ids IS NOT NULL THEN
    UPDATE public.lead_followup_enrollments
    SET status = 'stopped', stopped_at = now(), stopped_reason = 'stage_changed', updated_at = now()
    WHERE id = ANY(v_enrollment_ids);

    UPDATE public.lead_followup_enrollment_steps
    SET status = 'skipped'
    WHERE enrollment_id = ANY(v_enrollment_ids) AND status = 'pending';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_stop_cadence_on_stage_change
AFTER UPDATE ON public.leads
FOR EACH ROW
WHEN (OLD.stage_id IS DISTINCT FROM NEW.stage_id)
EXECUTE FUNCTION public.stop_cadence_on_stage_change();

-- =====================================================
-- RLS
-- =====================================================
ALTER TABLE public.ai_followup_cadence_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_followup_cadence_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_followup_enrollments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_followup_enrollment_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_followup_account_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lead_followup_email_queue ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.ai_followup_cadence_templates TO service_role;
GRANT ALL ON public.ai_followup_cadence_steps TO service_role;
GRANT ALL ON public.lead_followup_enrollments TO service_role;
GRANT ALL ON public.lead_followup_enrollment_steps TO service_role;
GRANT ALL ON public.ai_followup_account_settings TO service_role;
GRANT ALL ON public.lead_followup_email_queue TO service_role;

-- Templates: qualquer usuário da conta (ou global) pode ver; só a agência gerencia
CREATE POLICY "Ver templates da conta ou globais"
ON public.ai_followup_cadence_templates FOR SELECT TO authenticated
USING (
  account_id IS NULL
  OR account_id = public.get_user_account_id()
  OR public.user_has_staff_access(account_id)
  OR public.is_agency_member()
);

CREATE POLICY "Agencia gerencia templates"
ON public.ai_followup_cadence_templates FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

CREATE POLICY "Ver passos de templates visiveis"
ON public.ai_followup_cadence_steps FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.ai_followup_cadence_templates t
    WHERE t.id = template_id
      AND (
        t.account_id IS NULL
        OR t.account_id = public.get_user_account_id()
        OR public.user_has_staff_access(t.account_id)
        OR public.is_agency_member()
      )
  )
);

CREATE POLICY "Agencia gerencia passos de templates"
ON public.ai_followup_cadence_steps FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

-- Enrollments: conta vê e gerencia as suas; agência vê e gerencia todas
CREATE POLICY "Conta ve e gerencia suas inscricoes"
ON public.lead_followup_enrollments FOR ALL TO authenticated
USING (
  account_id = public.get_user_account_id()
  OR public.user_has_staff_access(account_id)
  OR public.is_agency_member()
)
WITH CHECK (
  account_id = public.get_user_account_id()
  OR public.user_has_staff_access(account_id)
  OR public.is_agency_member()
);

CREATE POLICY "Conta ve e gerencia passos de suas inscricoes"
ON public.lead_followup_enrollment_steps FOR ALL TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.lead_followup_enrollments e
    WHERE e.id = enrollment_id
      AND (
        e.account_id = public.get_user_account_id()
        OR public.user_has_staff_access(e.account_id)
        OR public.is_agency_member()
      )
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.lead_followup_enrollments e
    WHERE e.id = enrollment_id
      AND (
        e.account_id = public.get_user_account_id()
        OR public.user_has_staff_access(e.account_id)
        OR public.is_agency_member()
      )
  )
);

-- Configuração por conta: conta ve (read-only); só a agência ativa/edita
CREATE POLICY "Conta ve sua configuracao do agente"
ON public.ai_followup_account_settings FOR SELECT TO authenticated
USING (
  account_id = public.get_user_account_id()
  OR public.user_has_staff_access(account_id)
  OR public.is_agency_member()
);

CREATE POLICY "Agencia gerencia configuracao do agente"
ON public.ai_followup_account_settings FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

-- Fila de email: apenas leitura para a conta (envio é feito via service_role)
CREATE POLICY "Conta ve fila de email de seus leads"
ON public.lead_followup_email_queue FOR SELECT TO authenticated
USING (
  account_id = public.get_user_account_id()
  OR public.user_has_staff_access(account_id)
  OR public.is_agency_member()
);
