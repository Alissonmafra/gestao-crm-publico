CREATE TABLE public.video_shoot_schedules (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  data date NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  observacoes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE public.video_edit_logs (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  data date NOT NULL,
  quantidade integer NOT NULL DEFAULT 0,
  observacoes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.video_shoot_schedules TO authenticated;
GRANT ALL ON public.video_shoot_schedules TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.video_edit_logs TO authenticated;
GRANT ALL ON public.video_edit_logs TO service_role;

ALTER TABLE public.video_shoot_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.video_edit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "video_shoot_schedules_access" ON public.video_shoot_schedules
FOR ALL TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "video_edit_logs_access" ON public.video_edit_logs
FOR ALL TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
)
WITH CHECK (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE INDEX idx_video_shoot_schedules_account_data ON public.video_shoot_schedules(account_id, data);
CREATE INDEX idx_video_edit_logs_account_data ON public.video_edit_logs(account_id, data);

CREATE TRIGGER update_video_shoot_schedules_updated_at
BEFORE UPDATE ON public.video_shoot_schedules
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_video_edit_logs_updated_at
BEFORE UPDATE ON public.video_edit_logs
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();