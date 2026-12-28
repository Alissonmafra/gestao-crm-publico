
CREATE TABLE public.lead_observations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id uuid REFERENCES public.leads(id) ON DELETE CASCADE NOT NULL,
  account_id uuid NOT NULL,
  content text NOT NULL,
  created_by uuid NOT NULL,
  created_by_name text,
  created_at timestamptz DEFAULT now()
);

ALTER TABLE public.lead_observations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view observations of their account" ON public.lead_observations
  FOR SELECT TO authenticated
  USING (user_belongs_to_account(account_id) OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can insert observations in their account" ON public.lead_observations
  FOR INSERT TO authenticated
  WITH CHECK (user_belongs_to_account(account_id) OR has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Admins can manage all observations" ON public.lead_observations
  FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_lead_observations_lead_id ON public.lead_observations(lead_id);
CREATE INDEX idx_lead_observations_account_id ON public.lead_observations(account_id);
