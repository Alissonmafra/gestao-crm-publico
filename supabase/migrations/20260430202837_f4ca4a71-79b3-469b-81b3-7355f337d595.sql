-- Tabela de links rastreáveis
CREATE TABLE public.wa_tracking_links (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id UUID NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  destination_phone TEXT NOT NULL,
  default_message TEXT,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_wa_tracking_links_account ON public.wa_tracking_links(account_id);
CREATE INDEX idx_wa_tracking_links_slug ON public.wa_tracking_links(slug);

ALTER TABLE public.wa_tracking_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view their account links"
  ON public.wa_tracking_links FOR SELECT
  USING (account_id = get_user_account_id() OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users create links in their account"
  ON public.wa_tracking_links FOR INSERT
  WITH CHECK (account_id = get_user_account_id() OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users update their account links"
  ON public.wa_tracking_links FOR UPDATE
  USING (account_id = get_user_account_id() OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users delete their account links"
  ON public.wa_tracking_links FOR DELETE
  USING (account_id = get_user_account_id() OR has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_wa_tracking_links_updated_at
  BEFORE UPDATE ON public.wa_tracking_links
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Tabela de cliques
CREATE TABLE public.wa_tracking_clicks (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  link_id UUID REFERENCES public.wa_tracking_links(id) ON DELETE SET NULL,
  account_id UUID NOT NULL,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  utm_content TEXT,
  utm_term TEXT,
  referrer TEXT,
  user_agent TEXT,
  ip TEXT,
  consumed_at TIMESTAMPTZ,
  consumed_by_lead_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_wa_tracking_clicks_code ON public.wa_tracking_clicks(code);
CREATE INDEX idx_wa_tracking_clicks_account ON public.wa_tracking_clicks(account_id);
CREATE INDEX idx_wa_tracking_clicks_link ON public.wa_tracking_clicks(link_id);

ALTER TABLE public.wa_tracking_clicks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view their account clicks"
  ON public.wa_tracking_clicks FOR SELECT
  USING (account_id = get_user_account_id() OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins manage all clicks"
  ON public.wa_tracking_clicks FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));