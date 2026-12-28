-- Ligações de acompanhamento (CS) com cadência por cliente (ex: 15 ou 30 dias)
ALTER TABLE public.agency_clients ADD COLUMN cs_call_cadence_days integer;

CREATE TABLE public.cs_followup_calls (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES public.agency_clients(id) ON DELETE CASCADE,
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  scheduled_date date NOT NULL,
  contact_made boolean,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_cs_followup_calls_client ON public.cs_followup_calls(client_id, scheduled_date DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cs_followup_calls TO authenticated;
GRANT ALL ON public.cs_followup_calls TO service_role;
ALTER TABLE public.cs_followup_calls ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members can view followup calls"
  ON public.cs_followup_calls FOR SELECT TO authenticated
  USING (public.is_agency_member());
CREATE POLICY "Agency members can insert followup calls"
  ON public.cs_followup_calls FOR INSERT TO authenticated
  WITH CHECK (public.is_agency_member());
CREATE POLICY "Agency members can update followup calls"
  ON public.cs_followup_calls FOR UPDATE TO authenticated
  USING (public.is_agency_member()) WITH CHECK (public.is_agency_member());
CREATE POLICY "Agency members can delete followup calls"
  ON public.cs_followup_calls FOR DELETE TO authenticated
  USING (public.is_agency_member());

CREATE TRIGGER trg_cs_followup_calls_updated_at
  BEFORE UPDATE ON public.cs_followup_calls
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Reuniões de apresentação de resultados: se foi realizada e quem participou
-- (ids de agency_staff; o ideal é social media + CS + gestor de tráfego da conta)
CREATE TABLE public.cs_results_meetings (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  client_id uuid NOT NULL REFERENCES public.agency_clients(id) ON DELETE CASCADE,
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  scheduled_date date NOT NULL,
  held boolean,
  participant_staff_ids uuid[] NOT NULL DEFAULT '{}',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_cs_results_meetings_client ON public.cs_results_meetings(client_id, scheduled_date DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.cs_results_meetings TO authenticated;
GRANT ALL ON public.cs_results_meetings TO service_role;
ALTER TABLE public.cs_results_meetings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members can view results meetings"
  ON public.cs_results_meetings FOR SELECT TO authenticated
  USING (public.is_agency_member());
CREATE POLICY "Agency members can insert results meetings"
  ON public.cs_results_meetings FOR INSERT TO authenticated
  WITH CHECK (public.is_agency_member());
CREATE POLICY "Agency members can update results meetings"
  ON public.cs_results_meetings FOR UPDATE TO authenticated
  USING (public.is_agency_member()) WITH CHECK (public.is_agency_member());
CREATE POLICY "Agency members can delete results meetings"
  ON public.cs_results_meetings FOR DELETE TO authenticated
  USING (public.is_agency_member());

CREATE TRIGGER trg_cs_results_meetings_updated_at
  BEFORE UPDATE ON public.cs_results_meetings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
