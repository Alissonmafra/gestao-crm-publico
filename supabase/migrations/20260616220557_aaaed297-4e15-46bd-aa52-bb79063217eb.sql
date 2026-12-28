
CREATE TYPE public.commercial_activity_kind AS ENUM (
  'indicacao_recebida',
  'reuniao_agendada',
  'reuniao_realizada',
  'follow_up',
  'social_selling',
  'contrato_fechado_indicacao'
);

CREATE TABLE public.commercial_activities (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  staff_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  activity_date date NOT NULL DEFAULT CURRENT_DATE,
  kind public.commercial_activity_kind NOT NULL,
  quantity integer NOT NULL DEFAULT 1,
  referrer_name text,
  referred_name text,
  client_name text,
  contract_value numeric,
  notes text,
  source text NOT NULL DEFAULT 'app',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_commercial_activities_account_date ON public.commercial_activities(account_id, activity_date DESC);
CREATE INDEX idx_commercial_activities_staff ON public.commercial_activities(staff_id);
CREATE INDEX idx_commercial_activities_kind ON public.commercial_activities(kind);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.commercial_activities TO authenticated;
GRANT ALL ON public.commercial_activities TO service_role;

ALTER TABLE public.commercial_activities ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members can view activities"
  ON public.commercial_activities FOR SELECT
  TO authenticated
  USING (public.is_agency_member());

CREATE POLICY "Agency members can insert activities"
  ON public.commercial_activities FOR INSERT
  TO authenticated
  WITH CHECK (public.is_agency_member());

CREATE POLICY "Owners/admins or own activities can update"
  ON public.commercial_activities FOR UPDATE
  TO authenticated
  USING (
    public.current_agency_staff_role() IN ('owner','admin')
    OR created_by = auth.uid()
    OR staff_id = public.current_agency_staff_id()
  );

CREATE POLICY "Owners/admins or own activities can delete"
  ON public.commercial_activities FOR DELETE
  TO authenticated
  USING (
    public.current_agency_staff_role() IN ('owner','admin')
    OR created_by = auth.uid()
    OR staff_id = public.current_agency_staff_id()
  );

CREATE TRIGGER trg_commercial_activities_updated_at
  BEFORE UPDATE ON public.commercial_activities
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
