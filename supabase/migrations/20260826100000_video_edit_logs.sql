-- Registro diário de edições de vídeo (aba "Edições" dentro da tela
-- "Agendamentos Vídeo Maker") — contagem simples por dia e por cliente,
-- companheiro de video_shoot_schedules (que registra as captações).
CREATE TABLE public.video_edit_logs (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  data date not null,
  quantidade integer not null default 0,
  observacoes text,
  created_by uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

CREATE INDEX idx_video_edit_logs_account_id ON public.video_edit_logs(account_id);
CREATE INDEX idx_video_edit_logs_data ON public.video_edit_logs(data);

CREATE TRIGGER update_video_edit_logs_updated_at
BEFORE UPDATE ON public.video_edit_logs
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.video_edit_logs ENABLE ROW LEVEL SECURITY;

-- Mesma audiência de video_shoot_schedules — reaproveita a permissão
-- can_video_schedule (é a mesma tela, só uma aba diferente).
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
