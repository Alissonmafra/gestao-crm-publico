CREATE TABLE public.client_revenue_months (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  year integer NOT NULL,
  month integer NOT NULL CHECK (month BETWEEN 1 AND 12),
  revenue numeric NOT NULL DEFAULT 0,
  sales_count integer,
  goal numeric,
  ad_spend numeric,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX client_revenue_months_account_period_key
  ON public.client_revenue_months (account_id, year, month);
CREATE INDEX client_revenue_months_account_idx
  ON public.client_revenue_months (account_id, year DESC, month DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_revenue_months TO authenticated;
GRANT ALL ON public.client_revenue_months TO service_role;

ALTER TABLE public.client_revenue_months ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members manage client revenue"
  ON public.client_revenue_months FOR ALL TO authenticated
  USING (public.is_agency_member())
  WITH CHECK (public.is_agency_member());

CREATE TRIGGER trg_client_revenue_months_updated_at
  BEFORE UPDATE ON public.client_revenue_months
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();