-- As tabelas video_shoot_schedules e video_edit_logs já foram criadas em
-- produção pelo próprio Lovable (auto-heal ao detectar as tabelas
-- referenciadas no código sem existir no banco ainda) — com uma RLS mais
-- ampla (user_belongs_to_account OR user_has_staff_access OR admin) que dá
-- acesso a TODO funcionário da agência, sem passar pela permissão
-- can_video_schedule por cliente que era o design original. Esta migration
-- alinha o banco ao design pretendido, sem recriar as tabelas.

ALTER TABLE public.staff_client_permissions
ADD COLUMN IF NOT EXISTS can_video_schedule boolean DEFAULT false;

DROP POLICY IF EXISTS "video_shoot_schedules_access" ON public.video_shoot_schedules;
DROP POLICY IF EXISTS "video_edit_logs_access" ON public.video_edit_logs;

CREATE POLICY "Admins da agência gerenciam agendamentos de vídeo"
ON public.video_shoot_schedules
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.agency_staff ast
    WHERE ast.user_id = auth.uid()
    AND ast.is_active = true
    AND ast.role IN ('owner', 'admin')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.agency_staff ast
    WHERE ast.user_id = auth.uid()
    AND ast.is_active = true
    AND ast.role IN ('owner', 'admin')
  )
);

CREATE POLICY "Colaboradores com permissão veem agendamentos de vídeo"
ON public.video_shoot_schedules
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = video_shoot_schedules.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_video_schedule = true
  )
);

CREATE POLICY "Colaboradores com permissão criam agendamentos de vídeo"
ON public.video_shoot_schedules
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = video_shoot_schedules.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_video_schedule = true
  )
);

CREATE POLICY "Colaboradores com permissão atualizam agendamentos de vídeo"
ON public.video_shoot_schedules
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = video_shoot_schedules.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_video_schedule = true
  )
);

CREATE POLICY "Colaboradores com permissão excluem agendamentos de vídeo"
ON public.video_shoot_schedules
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = video_shoot_schedules.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_video_schedule = true
  )
);

CREATE POLICY "Admins da agência gerenciam registros de edição"
ON public.video_edit_logs
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM public.agency_staff ast
    WHERE ast.user_id = auth.uid()
    AND ast.is_active = true
    AND ast.role IN ('owner', 'admin')
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.agency_staff ast
    WHERE ast.user_id = auth.uid()
    AND ast.is_active = true
    AND ast.role IN ('owner', 'admin')
  )
);

CREATE POLICY "Colaboradores com permissão veem registros de edição"
ON public.video_edit_logs
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = video_edit_logs.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_video_schedule = true
  )
);

CREATE POLICY "Colaboradores com permissão criam registros de edição"
ON public.video_edit_logs
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = video_edit_logs.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_video_schedule = true
  )
);

CREATE POLICY "Colaboradores com permissão atualizam registros de edição"
ON public.video_edit_logs
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = video_edit_logs.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_video_schedule = true
  )
);

CREATE POLICY "Colaboradores com permissão excluem registros de edição"
ON public.video_edit_logs
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = video_edit_logs.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_video_schedule = true
  )
);
