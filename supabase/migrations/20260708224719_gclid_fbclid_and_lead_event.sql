-- Captura gclid/fbclid no clique e no lead, e adiciona um evento de "Lead"
-- (disparado em toda criação de lead, inclusive orgânico) além do evento de "Ganho".

ALTER TABLE public.wa_tracking_clicks ADD COLUMN gclid text;
ALTER TABLE public.wa_tracking_clicks ADD COLUMN fbclid text;

ALTER TABLE public.leads ADD COLUMN gclid text;
ALTER TABLE public.leads ADD COLUMN fbclid text;

-- Segunda Conversion Action do Google Ads, específica para o evento de Lead
-- (o campo já existente google_ads_conversion_action_id passa a representar "Ganho")
ALTER TABLE public.ad_conversion_account_settings
ADD COLUMN google_ads_lead_conversion_action_id text;

-- event_type diferencia o evento de topo de funil ("lead", em toda criação)
-- do evento de conversão de fato ("won", quando o lead vira "Ganho")
ALTER TABLE public.ad_conversion_events
ADD COLUMN event_type text NOT NULL DEFAULT 'won' CHECK (event_type IN ('lead', 'won'));

CREATE INDEX idx_ad_conversion_events_event_type ON public.ad_conversion_events(event_type);

-- =====================================================
-- TRIGGER: enfileirar evento de "Lead" em toda criação de lead (qualquer origem)
-- =====================================================
CREATE OR REPLACE FUNCTION public.queue_ad_conversion_on_lead_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.account_id IS NOT NULL THEN
    INSERT INTO public.ad_conversion_events (lead_id, account_id, lead_value, event_type)
    VALUES (NEW.id, NEW.account_id, NULL, 'lead');
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_queue_ad_conversion_on_lead_created
AFTER INSERT ON public.leads
FOR EACH ROW
EXECUTE FUNCTION public.queue_ad_conversion_on_lead_created();
