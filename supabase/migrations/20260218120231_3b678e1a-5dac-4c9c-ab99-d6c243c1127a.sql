
CREATE TABLE public.agency_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),

  -- identificacao
  name text NOT NULL,
  status text NOT NULL DEFAULT 'ativo',
  obs text,

  -- contrato / financeiro
  start_date date,
  end_date date,
  contract_months int,
  monthly_value numeric(12,2),
  monthly_value_tp numeric(12,2),
  monthly_value_sm numeric(12,2),
  due_day int,
  use_conta_azul boolean DEFAULT false,
  has_contract boolean DEFAULT false,

  -- operacao
  has_social_media boolean DEFAULT false,
  has_video_maker boolean DEFAULT false,
  has_traffic_paid boolean DEFAULT false,
  posts_per_month int,

  sm_responsible_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  vm_responsible_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  tp_responsible_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,

  -- midia / contas
  instagram_url text,
  meta_business text,
  meta_ads_account text,
  google_ads_account text,
  drive_folder_url text,

  meta_investment numeric(12,2),
  google_investment numeric(12,2),
  cpa_meta numeric(12,2),
  cpa_google numeric(12,2),

  -- vinculos opcionais
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,

  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Validacao via trigger
CREATE OR REPLACE FUNCTION public.validate_agency_client_status()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status NOT IN ('ativo','pausado','cancelado','prospecto') THEN
    RAISE EXCEPTION 'Status invalido: %', NEW.status;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_validate_agency_client_status
  BEFORE INSERT OR UPDATE ON public.agency_clients
  FOR EACH ROW EXECUTE FUNCTION public.validate_agency_client_status();

-- Trigger updated_at
CREATE TRIGGER trg_agency_clients_updated_at
  BEFORE UPDATE ON public.agency_clients
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- RLS: apenas admins
ALTER TABLE public.agency_clients ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins podem gerenciar agency_clients"
  ON public.agency_clients FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));
