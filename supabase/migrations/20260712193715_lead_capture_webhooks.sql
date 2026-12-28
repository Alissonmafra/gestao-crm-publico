-- Webhook público de captura de leads (formulários de WordPress/Elementor/outros
-- construtores de site) — uma URL com token único por conta.

CREATE TABLE public.lead_capture_webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  name text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_lead_capture_webhooks_account ON public.lead_capture_webhooks(account_id);
CREATE INDEX idx_lead_capture_webhooks_token ON public.lead_capture_webhooks(token);

CREATE TRIGGER trg_lead_capture_webhooks_updated_at
BEFORE UPDATE ON public.lead_capture_webhooks
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.lead_capture_webhooks ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.lead_capture_webhooks TO service_role;

CREATE POLICY "Conta ve seus webhooks de captura"
ON public.lead_capture_webhooks FOR SELECT TO authenticated
USING (
  account_id = public.get_user_account_id()
  OR public.user_has_staff_access(account_id)
  OR public.is_agency_member()
);

CREATE POLICY "Agencia gerencia webhooks de captura"
ON public.lead_capture_webhooks FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());
