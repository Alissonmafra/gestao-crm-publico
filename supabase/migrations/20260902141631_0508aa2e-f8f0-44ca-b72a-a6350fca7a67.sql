ALTER TABLE public.staff_client_permissions ADD COLUMN IF NOT EXISTS can_video_schedule boolean NOT NULL DEFAULT false;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_client_permissions TO authenticated;
GRANT ALL ON public.staff_client_permissions TO service_role;