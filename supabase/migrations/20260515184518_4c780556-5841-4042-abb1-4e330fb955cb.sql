
-- Create agency_client_contracts table for tracking contract renewal history
CREATE TABLE public.agency_client_contracts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id uuid NOT NULL REFERENCES public.agency_clients(id) ON DELETE CASCADE,
  account_id uuid,
  start_date date,
  end_date date,
  contract_months integer,
  monthly_value numeric,
  monthly_value_tp numeric,
  monthly_value_sm numeric,
  notes text,
  is_current boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX idx_agency_client_contracts_client ON public.agency_client_contracts(client_id);
CREATE UNIQUE INDEX idx_agency_client_contracts_one_current
  ON public.agency_client_contracts(client_id) WHERE is_current = true;

ALTER TABLE public.agency_client_contracts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage agency_client_contracts"
  ON public.agency_client_contracts FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Agency members view agency_client_contracts"
  ON public.agency_client_contracts FOR SELECT
  TO authenticated
  USING (is_agency_member());

CREATE TRIGGER update_agency_client_contracts_updated_at
  BEFORE UPDATE ON public.agency_client_contracts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Migrate existing contracts: 1 row per existing client with start_date or monthly_value
INSERT INTO public.agency_client_contracts
  (client_id, account_id, start_date, end_date, contract_months, monthly_value, monthly_value_tp, monthly_value_sm, is_current)
SELECT
  id, account_id, start_date, end_date, contract_months, monthly_value, monthly_value_tp, monthly_value_sm, true
FROM public.agency_clients
WHERE start_date IS NOT NULL OR monthly_value IS NOT NULL;
