CREATE TABLE public.video_edit_plans (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  week_start date NOT NULL,
  planejado integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (account_id, week_start)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.video_edit_plans TO authenticated;
GRANT ALL ON public.video_edit_plans TO service_role;

ALTER TABLE public.video_edit_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members manage video edit plans"
ON public.video_edit_plans
FOR ALL
TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

CREATE TRIGGER trg_video_edit_plans_updated_at
BEFORE UPDATE ON public.video_edit_plans
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();