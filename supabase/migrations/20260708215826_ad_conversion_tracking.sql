-- Disparo de conversão (Meta CAPI, GA4, Google Ads) quando um lead vira "Ganho"

-- =====================================================
-- CONFIGURAÇÃO POR CONTA (controle da agência)
-- =====================================================
CREATE TABLE public.ad_conversion_account_settings (
  account_id uuid PRIMARY KEY REFERENCES public.accounts(id) ON DELETE CASCADE,
  meta_enabled boolean NOT NULL DEFAULT false,
  meta_pixel_id text,
  meta_access_token text,
  ga4_enabled boolean NOT NULL DEFAULT false,
  ga4_measurement_id text,
  ga4_api_secret text,
  google_ads_enabled boolean NOT NULL DEFAULT false,
  google_ads_customer_id text,
  google_ads_conversion_action_id text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

CREATE TRIGGER trg_ad_conversion_account_settings_updated_at
BEFORE UPDATE ON public.ad_conversion_account_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================
-- FILA/LOG DE EVENTOS DE CONVERSÃO
-- =====================================================
CREATE TABLE public.ad_conversion_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  lead_value numeric,
  meta_status text NOT NULL DEFAULT 'pending' CHECK (meta_status IN ('pending','sent','skipped','failed')),
  meta_error text,
  meta_attempts int NOT NULL DEFAULT 0,
  ga4_status text NOT NULL DEFAULT 'pending' CHECK (ga4_status IN ('pending','sent','skipped','failed')),
  ga4_error text,
  ga4_attempts int NOT NULL DEFAULT 0,
  google_ads_status text NOT NULL DEFAULT 'pending' CHECK (google_ads_status IN ('pending','sent','skipped','failed')),
  google_ads_error text,
  google_ads_attempts int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_ad_conversion_events_lead ON public.ad_conversion_events(lead_id);
CREATE INDEX idx_ad_conversion_events_account ON public.ad_conversion_events(account_id);
CREATE INDEX idx_ad_conversion_events_pending ON public.ad_conversion_events(id)
  WHERE meta_status = 'pending' OR ga4_status = 'pending' OR google_ads_status = 'pending';

CREATE TRIGGER trg_ad_conversion_events_updated_at
BEFORE UPDATE ON public.ad_conversion_events
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================
-- TRIGGER: enfileirar conversão quando o lead entra na etapa "Ganho"
-- =====================================================
CREATE OR REPLACE FUNCTION public.queue_ad_conversion_on_won()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stage_name text;
BEGIN
  IF NEW.stage_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT name INTO v_stage_name FROM public.pipeline_stages WHERE id = NEW.stage_id;

  IF v_stage_name = 'Ganho' THEN
    INSERT INTO public.ad_conversion_events (lead_id, account_id, lead_value)
    VALUES (NEW.id, NEW.account_id, NEW.valor);
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_queue_ad_conversion_on_won
AFTER UPDATE ON public.leads
FOR EACH ROW
WHEN (OLD.stage_id IS DISTINCT FROM NEW.stage_id)
EXECUTE FUNCTION public.queue_ad_conversion_on_won();

-- =====================================================
-- RLS
-- =====================================================
ALTER TABLE public.ad_conversion_account_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ad_conversion_events ENABLE ROW LEVEL SECURITY;

GRANT ALL ON public.ad_conversion_account_settings TO service_role;
GRANT ALL ON public.ad_conversion_events TO service_role;

CREATE POLICY "Conta ve sua configuracao de conversao"
ON public.ad_conversion_account_settings FOR SELECT TO authenticated
USING (
  account_id = public.get_user_account_id()
  OR public.user_has_staff_access(account_id)
  OR public.is_agency_member()
);

CREATE POLICY "Agencia gerencia configuracao de conversao"
ON public.ad_conversion_account_settings FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

CREATE POLICY "Conta ve eventos de conversao de seus leads"
ON public.ad_conversion_events FOR SELECT TO authenticated
USING (
  account_id = public.get_user_account_id()
  OR public.user_has_staff_access(account_id)
  OR public.is_agency_member()
);
