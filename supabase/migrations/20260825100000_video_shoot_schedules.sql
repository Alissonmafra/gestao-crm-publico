-- Agendamentos de captação de vídeo (tela "Agendamentos Vídeo Maker" no
-- Painel Admin) — o vídeo maker da agência agenda por cliente o dia da
-- captação, com uma lista de temas (cada um com seu script) e quantos
-- vídeos foram captados de cada tema.
CREATE TABLE public.video_shoot_schedules (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  data date not null,
  items jsonb not null default '[]'::jsonb, -- [{ tema text, script text, quantidade int }]
  observacoes text,
  created_by uuid references auth.users(id),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

CREATE INDEX idx_video_shoot_schedules_account_id ON public.video_shoot_schedules(account_id);
CREATE INDEX idx_video_shoot_schedules_data ON public.video_shoot_schedules(data);

CREATE TRIGGER update_video_shoot_schedules_updated_at
BEFORE UPDATE ON public.video_shoot_schedules
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.video_shoot_schedules ENABLE ROW LEVEL SECURITY;

-- Owner/admin da agência têm acesso total (mesmo padrão de social_posts).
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

-- Colaboradores com a permissão específica can_video_schedule pra aquele
-- cliente (mesmo padrão de can_calendar em social_posts).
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

-- Nova permissão granular, mesmo padrão de can_calendar/can_campaigns.
ALTER TABLE public.staff_client_permissions
ADD COLUMN IF NOT EXISTS can_video_schedule boolean DEFAULT false;
