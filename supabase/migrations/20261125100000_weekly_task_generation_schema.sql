-- Geração semanal (rolling) de tarefas + responsável sempre vindo do cliente + tarefas
-- ligadas ao Calendário de Conteúdo. Esta migration só cria o esquema; a lógica vem
-- nas migrations seguintes (20261125100100, 20261125100200, 20261125100300).

-- Novos papéis responsáveis por cliente, mesmo padrão de sm/vm/tp_responsible_id.
ALTER TABLE public.agency_clients
  ADD COLUMN IF NOT EXISTS is_food_client boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cs_responsible_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pm_responsible_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS cardapio_responsible_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL;

-- Papel usado pra resolver o responsável (template item -> série -> tarefa), e marca de
-- "o dia não é fixo, escolha automática balanceando carga do gestor" (Tráfego semanal, GMN mensal).
ALTER TABLE public.agency_task_template_items
  ADD COLUMN IF NOT EXISTS auto_distribute boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_food_only boolean NOT NULL DEFAULT false;

-- Papel novo pro Onboarding condicional a cliente Food ("Gestor de Cardápio Digital").
ALTER TYPE public.task_area ADD VALUE IF NOT EXISTS 'cardapio_digital';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agency_task_template_items_role_chk'
  ) THEN
    ALTER TABLE public.agency_task_template_items
      ADD CONSTRAINT agency_task_template_items_role_chk
      CHECK (default_assigned_role IS NULL OR default_assigned_role IN ('sm','vm','tp','cs','pm','cardapio'));
  END IF;
END $$;

ALTER TABLE public.agency_task_series
  ADD COLUMN IF NOT EXISTS responsible_role text,
  ADD COLUMN IF NOT EXISTS auto_distribute boolean NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agency_task_series_role_chk'
  ) THEN
    ALTER TABLE public.agency_task_series
      ADD CONSTRAINT agency_task_series_role_chk
      CHECK (responsible_role IS NULL OR responsible_role IN ('sm','vm','tp','cs','pm','cardapio'));
  END IF;
END $$;

ALTER TABLE public.agency_tasks
  ADD COLUMN IF NOT EXISTS responsible_role text,
  ADD COLUMN IF NOT EXISTS archived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS archived_at timestamptz;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'agency_tasks_role_chk'
  ) THEN
    ALTER TABLE public.agency_tasks
      ADD CONSTRAINT agency_tasks_role_chk
      CHECK (responsible_role IS NULL OR responsible_role IN ('sm','vm','tp','cs','pm','cardapio'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS agency_tasks_archived_idx ON public.agency_tasks(account_id, archived) WHERE NOT archived;

-- Permite esconder, da tela de "Aplicar modelo", os modelos substituídos por mecanismos
-- automáticos (as 5 variações antigas de Tráfego Pago por dia, as 5 de Social Media por
-- dia) sem apagá-los — séries já ativas continuam referenciando o template_id normalmente.
ALTER TABLE public.agency_task_templates
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;
