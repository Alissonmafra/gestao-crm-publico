-- =====================================================
-- ENUMS
-- =====================================================
CREATE TYPE public.task_status AS ENUM (
  'a_fazer', 'em_andamento', 'aguardando_cliente', 'em_revisao', 'concluido', 'atrasado'
);

CREATE TYPE public.task_priority AS ENUM (
  'baixa', 'media', 'alta', 'urgente'
);

CREATE TYPE public.task_area AS ENUM (
  'trafego_pago', 'social_media', 'video_maker', 'designer', 'site',
  'onboarding', 'comercial', 'administrativo'
);

CREATE TYPE public.task_recurrence AS ENUM (
  'unica', 'diaria', 'semanal', 'quinzenal', 'mensal'
);

-- =====================================================
-- HELPER FUNCTION
-- =====================================================
CREATE OR REPLACE FUNCTION public.is_agency_member()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    public.has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.agency_staff
      WHERE user_id = auth.uid() AND is_active = true
    );
$$;

-- =====================================================
-- TABLE: agency_task_templates
-- =====================================================
CREATE TABLE public.agency_task_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  is_onboarding boolean NOT NULL DEFAULT false,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_task_templates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members manage templates"
ON public.agency_task_templates
FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

CREATE TRIGGER trg_templates_updated_at
BEFORE UPDATE ON public.agency_task_templates
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================
-- TABLE: agency_task_template_items
-- =====================================================
CREATE TABLE public.agency_task_template_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.agency_task_templates(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  area public.task_area NOT NULL DEFAULT 'administrativo',
  priority public.task_priority NOT NULL DEFAULT 'media',
  default_assigned_role text, -- 'sm_responsible' | 'vm_responsible' | 'tp_responsible' | null
  due_offset_days integer NOT NULL DEFAULT 7,
  recurrence public.task_recurrence NOT NULL DEFAULT 'unica',
  order_index integer NOT NULL DEFAULT 0,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_task_template_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members manage template items"
ON public.agency_task_template_items
FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

CREATE INDEX idx_template_items_template ON public.agency_task_template_items(template_id, order_index);

-- =====================================================
-- TABLE: agency_tasks
-- =====================================================
CREATE TABLE public.agency_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  description text,
  account_id uuid REFERENCES public.accounts(id) ON DELETE SET NULL,
  assigned_to_staff_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  area public.task_area NOT NULL DEFAULT 'administrativo',
  priority public.task_priority NOT NULL DEFAULT 'media',
  status public.task_status NOT NULL DEFAULT 'a_fazer',
  start_date date,
  due_date date,
  recurrence public.task_recurrence NOT NULL DEFAULT 'unica',
  recurrence_parent_id uuid REFERENCES public.agency_tasks(id) ON DELETE SET NULL,
  template_id uuid REFERENCES public.agency_task_templates(id) ON DELETE SET NULL,
  observations text,
  external_links text[],
  created_by uuid,
  completed_at timestamptz,
  completed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_tasks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members view tasks"
ON public.agency_tasks
FOR SELECT TO authenticated
USING (public.is_agency_member());

CREATE POLICY "Agency members create tasks"
ON public.agency_tasks
FOR INSERT TO authenticated
WITH CHECK (public.is_agency_member());

CREATE POLICY "Agency members update tasks"
ON public.agency_tasks
FOR UPDATE TO authenticated
USING (public.is_agency_member());

CREATE POLICY "Admins or creator delete tasks"
ON public.agency_tasks
FOR DELETE TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR created_by = auth.uid()
);

CREATE INDEX idx_tasks_status ON public.agency_tasks(status);
CREATE INDEX idx_tasks_account ON public.agency_tasks(account_id);
CREATE INDEX idx_tasks_assigned ON public.agency_tasks(assigned_to_staff_id);
CREATE INDEX idx_tasks_due ON public.agency_tasks(due_date);

CREATE TRIGGER trg_tasks_updated_at
BEFORE UPDATE ON public.agency_tasks
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================
-- TABLE: agency_task_checklist
-- =====================================================
CREATE TABLE public.agency_task_checklist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.agency_tasks(id) ON DELETE CASCADE,
  label text NOT NULL,
  done boolean NOT NULL DEFAULT false,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_task_checklist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members manage checklist"
ON public.agency_task_checklist
FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

CREATE INDEX idx_checklist_task ON public.agency_task_checklist(task_id, order_index);

-- =====================================================
-- TABLE: agency_task_comments
-- =====================================================
CREATE TABLE public.agency_task_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.agency_tasks(id) ON DELETE CASCADE,
  author_id uuid,
  author_name text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_task_comments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members view comments"
ON public.agency_task_comments
FOR SELECT TO authenticated
USING (public.is_agency_member());

CREATE POLICY "Agency members create comments"
ON public.agency_task_comments
FOR INSERT TO authenticated
WITH CHECK (public.is_agency_member() AND author_id = auth.uid());

CREATE POLICY "Author or admin delete comments"
ON public.agency_task_comments
FOR DELETE TO authenticated
USING (author_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX idx_comments_task ON public.agency_task_comments(task_id, created_at);

-- =====================================================
-- TABLE: agency_task_attachments
-- =====================================================
CREATE TABLE public.agency_task_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.agency_tasks(id) ON DELETE CASCADE,
  file_name text NOT NULL,
  file_path text,
  external_url text,
  mime_type text,
  file_size bigint,
  uploaded_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_task_attachments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members manage attachments"
ON public.agency_task_attachments
FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

CREATE INDEX idx_attachments_task ON public.agency_task_attachments(task_id);

-- =====================================================
-- TABLE: agency_task_activity_log
-- =====================================================
CREATE TABLE public.agency_task_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid NOT NULL REFERENCES public.agency_tasks(id) ON DELETE CASCADE,
  actor_id uuid,
  actor_name text,
  action text NOT NULL, -- 'created' | 'status_changed' | 'assignee_changed' | 'commented' | 'completed' | 'edited' | 'deleted'
  from_value text,
  to_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_task_activity_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Agency members view activity"
ON public.agency_task_activity_log
FOR SELECT TO authenticated
USING (public.is_agency_member());

CREATE POLICY "Agency members insert activity"
ON public.agency_task_activity_log
FOR INSERT TO authenticated
WITH CHECK (public.is_agency_member());

CREATE INDEX idx_activity_task ON public.agency_task_activity_log(task_id, created_at DESC);

-- =====================================================
-- TABLE: agency_task_notifications
-- =====================================================
CREATE TABLE public.agency_task_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id uuid REFERENCES public.agency_tasks(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL,
  kind text NOT NULL, -- 'assigned' | 'due_soon' | 'overdue' | 'completed' | 'commented' | 'onboarding_created'
  message text,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_task_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Recipient views own notifications"
ON public.agency_task_notifications
FOR SELECT TO authenticated
USING (recipient_user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Recipient updates own notifications"
ON public.agency_task_notifications
FOR UPDATE TO authenticated
USING (recipient_user_id = auth.uid());

CREATE POLICY "Agency members insert notifications"
ON public.agency_task_notifications
FOR INSERT TO authenticated
WITH CHECK (public.is_agency_member());

CREATE INDEX idx_notif_recipient ON public.agency_task_notifications(recipient_user_id, read_at, created_at DESC);

-- =====================================================
-- TRIGGER: log task changes + auto-notify assignee
-- =====================================================
CREATE OR REPLACE FUNCTION public.log_task_changes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_assignee_user uuid;
BEGIN
  SELECT COALESCE(p.full_name, p.email) INTO v_actor_name
  FROM public.profiles p WHERE p.id = v_actor;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, to_value)
    VALUES (NEW.id, v_actor, v_actor_name, 'created', NEW.title);

    -- Notificar responsável
    IF NEW.assigned_to_staff_id IS NOT NULL THEN
      SELECT user_id INTO v_assignee_user FROM public.agency_staff WHERE id = NEW.assigned_to_staff_id;
      IF v_assignee_user IS NOT NULL AND v_assignee_user <> v_actor THEN
        INSERT INTO public.agency_task_notifications (task_id, recipient_user_id, kind, message)
        VALUES (NEW.id, v_assignee_user, 'assigned', 'Nova tarefa atribuída: ' || NEW.title);
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, from_value, to_value)
      VALUES (NEW.id, v_actor, v_actor_name, 'status_changed', OLD.status::text, NEW.status::text);

      IF NEW.status = 'concluido' AND OLD.status <> 'concluido' THEN
        NEW.completed_at := COALESCE(NEW.completed_at, now());
        NEW.completed_by := COALESCE(NEW.completed_by, v_actor);
        INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, to_value)
        VALUES (NEW.id, v_actor, v_actor_name, 'completed', NEW.title);
      END IF;
    END IF;

    IF NEW.assigned_to_staff_id IS DISTINCT FROM OLD.assigned_to_staff_id THEN
      INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, from_value, to_value)
      VALUES (NEW.id, v_actor, v_actor_name, 'assignee_changed',
              OLD.assigned_to_staff_id::text, NEW.assigned_to_staff_id::text);

      IF NEW.assigned_to_staff_id IS NOT NULL THEN
        SELECT user_id INTO v_assignee_user FROM public.agency_staff WHERE id = NEW.assigned_to_staff_id;
        IF v_assignee_user IS NOT NULL AND v_assignee_user <> v_actor THEN
          INSERT INTO public.agency_task_notifications (task_id, recipient_user_id, kind, message)
          VALUES (NEW.id, v_assignee_user, 'assigned', 'Tarefa atribuída a você: ' || NEW.title);
        END IF;
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_log_tasks
BEFORE INSERT OR UPDATE ON public.agency_tasks
FOR EACH ROW EXECUTE FUNCTION public.log_task_changes();

-- Comentários geram log + notificação para o responsável
CREATE OR REPLACE FUNCTION public.log_task_comment()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_assignee_user uuid;
  v_task_title text;
  v_assignee_staff uuid;
BEGIN
  INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, to_value)
  VALUES (NEW.task_id, NEW.author_id, NEW.author_name, 'commented', LEFT(NEW.message, 100));

  SELECT title, assigned_to_staff_id INTO v_task_title, v_assignee_staff
  FROM public.agency_tasks WHERE id = NEW.task_id;

  IF v_assignee_staff IS NOT NULL THEN
    SELECT user_id INTO v_assignee_user FROM public.agency_staff WHERE id = v_assignee_staff;
    IF v_assignee_user IS NOT NULL AND v_assignee_user <> NEW.author_id THEN
      INSERT INTO public.agency_task_notifications (task_id, recipient_user_id, kind, message)
      VALUES (NEW.task_id, v_assignee_user, 'commented',
              COALESCE(NEW.author_name, 'Alguém') || ' comentou em: ' || v_task_title);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_log_comments
AFTER INSERT ON public.agency_task_comments
FOR EACH ROW EXECUTE FUNCTION public.log_task_comment();

-- =====================================================
-- STORAGE BUCKET
-- =====================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('task-attachments', 'task-attachments', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Agency members read task attachments"
ON storage.objects FOR SELECT TO authenticated
USING (bucket_id = 'task-attachments' AND public.is_agency_member());

CREATE POLICY "Agency members upload task attachments"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'task-attachments' AND public.is_agency_member());

CREATE POLICY "Agency members delete task attachments"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'task-attachments' AND public.is_agency_member());

-- =====================================================
-- SEED: TEMPLATES
-- =====================================================
DO $$
DECLARE
  v_tpl uuid;
BEGIN
  -- 1. Onboarding Novo Cliente
  INSERT INTO public.agency_task_templates (name, description, is_onboarding)
  VALUES ('Onboarding Novo Cliente', 'Tarefas padrão ao iniciar um novo cliente', true)
  RETURNING id INTO v_tpl;

  INSERT INTO public.agency_task_template_items (template_id, title, area, priority, due_offset_days, order_index) VALUES
    (v_tpl, 'Reunião inicial com o cliente', 'onboarding', 'alta', 2, 0),
    (v_tpl, 'Coleta de briefing', 'onboarding', 'alta', 3, 1),
    (v_tpl, 'Solicitar acessos (redes, anúncios, sites)', 'onboarding', 'alta', 3, 2),
    (v_tpl, 'Configurar CRM', 'onboarding', 'media', 5, 3),
    (v_tpl, 'Configurar WhatsApp (Evolution)', 'onboarding', 'media', 5, 4),
    (v_tpl, 'Configurar Instagram', 'social_media', 'media', 5, 5),
    (v_tpl, 'Configurar conta de anúncios', 'trafego_pago', 'alta', 5, 6),
    (v_tpl, 'Configurar pixel e eventos de conversão', 'trafego_pago', 'alta', 7, 7),
    (v_tpl, 'Configurar Google Meu Negócio', 'trafego_pago', 'media', 7, 8),
    (v_tpl, 'Criar pasta no Google Drive', 'administrativo', 'media', 2, 9),
    (v_tpl, 'Cadastrar cliente nos sistemas internos', 'administrativo', 'media', 2, 10),
    (v_tpl, 'Validar contrato', 'comercial', 'alta', 5, 11),
    (v_tpl, 'Validar pagamento', 'administrativo', 'alta', 5, 12),
    (v_tpl, 'Definir responsáveis do cliente (TP/SM/VM)', 'administrativo', 'alta', 3, 13);

  -- 2. Rotina Mensal Social Media
  INSERT INTO public.agency_task_templates (name, description, is_onboarding)
  VALUES ('Rotina Mensal Social Media', 'Tarefas mensais recorrentes para social media', false)
  RETURNING id INTO v_tpl;
  INSERT INTO public.agency_task_template_items (template_id, title, area, priority, due_offset_days, recurrence, default_assigned_role, order_index) VALUES
    (v_tpl, 'Criar calendário editorial do mês', 'social_media', 'alta', 5, 'mensal', 'sm_responsible', 0),
    (v_tpl, 'Acompanhar engajamento do mês', 'social_media', 'media', 30, 'mensal', 'sm_responsible', 1),
    (v_tpl, 'Relatório mensal de social media', 'social_media', 'media', 30, 'mensal', 'sm_responsible', 2);

  -- 3. Rotina Semanal Social Media
  INSERT INTO public.agency_task_templates (name, description, is_onboarding)
  VALUES ('Rotina Semanal Social Media', 'Tarefas semanais de social media', false)
  RETURNING id INTO v_tpl;
  INSERT INTO public.agency_task_template_items (template_id, title, area, priority, due_offset_days, recurrence, default_assigned_role, order_index) VALUES
    (v_tpl, 'Escrever legendas da semana', 'social_media', 'media', 2, 'semanal', 'sm_responsible', 0),
    (v_tpl, 'Programar postagens', 'social_media', 'media', 3, 'semanal', 'sm_responsible', 1),
    (v_tpl, 'Revisar conteúdo com cliente', 'social_media', 'media', 4, 'semanal', 'sm_responsible', 2),
    (v_tpl, 'Fazer stories', 'social_media', 'baixa', 5, 'semanal', 'sm_responsible', 3),
    (v_tpl, 'Responder ajustes do cliente', 'social_media', 'alta', 2, 'semanal', 'sm_responsible', 4);

  -- 4. Rotina Gestor de Tráfego
  INSERT INTO public.agency_task_templates (name, description, is_onboarding)
  VALUES ('Rotina Gestor de Tráfego', 'Rotina semanal/mensal de tráfego pago', false)
  RETURNING id INTO v_tpl;
  INSERT INTO public.agency_task_template_items (template_id, title, area, priority, due_offset_days, recurrence, default_assigned_role, order_index) VALUES
    (v_tpl, 'Otimizar campanhas', 'trafego_pago', 'alta', 7, 'semanal', 'tp_responsible', 0),
    (v_tpl, 'Analisar métricas', 'trafego_pago', 'alta', 7, 'semanal', 'tp_responsible', 1),
    (v_tpl, 'Subir novos criativos', 'trafego_pago', 'media', 7, 'semanal', 'tp_responsible', 2),
    (v_tpl, 'Revisar orçamento', 'trafego_pago', 'media', 30, 'mensal', 'tp_responsible', 3),
    (v_tpl, 'Gerar relatório', 'trafego_pago', 'alta', 30, 'mensal', 'tp_responsible', 4);

  -- 5. Produção de Vídeos
  INSERT INTO public.agency_task_templates (name, description, is_onboarding)
  VALUES ('Produção de Vídeos', 'Pipeline de produção de vídeos', false)
  RETURNING id INTO v_tpl;
  INSERT INTO public.agency_task_template_items (template_id, title, area, priority, due_offset_days, default_assigned_role, order_index) VALUES
    (v_tpl, 'Gravar vídeo', 'video_maker', 'alta', 7, 'vm_responsible', 0),
    (v_tpl, 'Editar vídeo', 'video_maker', 'alta', 10, 'vm_responsible', 1),
    (v_tpl, 'Separar cortes', 'video_maker', 'media', 12, 'vm_responsible', 2),
    (v_tpl, 'Exportar arquivos', 'video_maker', 'media', 13, 'vm_responsible', 3),
    (v_tpl, 'Subir material no Drive', 'video_maker', 'media', 14, 'vm_responsible', 4);

  -- 6. Criação de Site
  INSERT INTO public.agency_task_templates (name, description, is_onboarding)
  VALUES ('Criação de Site', 'Etapas de criação de site institucional/landing', false)
  RETURNING id INTO v_tpl;
  INSERT INTO public.agency_task_template_items (template_id, title, area, priority, due_offset_days, order_index) VALUES
    (v_tpl, 'Briefing e referências', 'site', 'alta', 3, 0),
    (v_tpl, 'Wireframe / arquitetura', 'site', 'alta', 7, 1),
    (v_tpl, 'Design das páginas', 'site', 'alta', 14, 2),
    (v_tpl, 'Aprovação do cliente', 'site', 'media', 17, 3),
    (v_tpl, 'Desenvolvimento', 'site', 'alta', 25, 4),
    (v_tpl, 'Testes e ajustes', 'site', 'media', 28, 5),
    (v_tpl, 'Publicação', 'site', 'alta', 30, 6);

  -- 7. Configuração de CRM
  INSERT INTO public.agency_task_templates (name, description, is_onboarding)
  VALUES ('Configuração de CRM', 'Setup completo do CRM para o cliente', false)
  RETURNING id INTO v_tpl;
  INSERT INTO public.agency_task_template_items (template_id, title, area, priority, due_offset_days, order_index) VALUES
    (v_tpl, 'Configurar pipeline e etapas', 'onboarding', 'alta', 2, 0),
    (v_tpl, 'Cadastrar usuários', 'onboarding', 'alta', 2, 1),
    (v_tpl, 'Conectar WhatsApp', 'onboarding', 'alta', 3, 2),
    (v_tpl, 'Configurar webhook de leads', 'onboarding', 'alta', 3, 3),
    (v_tpl, 'Criar links rastreáveis iniciais', 'onboarding', 'media', 5, 4),
    (v_tpl, 'Treinamento com o cliente', 'onboarding', 'alta', 7, 5);

  -- 8. Lançamento de Campanha
  INSERT INTO public.agency_task_templates (name, description, is_onboarding)
  VALUES ('Lançamento de Campanha', 'Checklist completo para lançar uma campanha de tráfego', false)
  RETURNING id INTO v_tpl;
  INSERT INTO public.agency_task_template_items (template_id, title, area, priority, due_offset_days, default_assigned_role, order_index) VALUES
    (v_tpl, 'Definir objetivo e KPIs', 'trafego_pago', 'alta', 1, 'tp_responsible', 0),
    (v_tpl, 'Briefing criativo', 'trafego_pago', 'alta', 2, 'tp_responsible', 1),
    (v_tpl, 'Produzir criativos', 'designer', 'alta', 5, NULL, 2),
    (v_tpl, 'Configurar campanha', 'trafego_pago', 'alta', 6, 'tp_responsible', 3),
    (v_tpl, 'Instalar pixel / verificar conversões', 'trafego_pago', 'alta', 6, 'tp_responsible', 4),
    (v_tpl, 'Subir criativos', 'trafego_pago', 'alta', 7, 'tp_responsible', 5),
    (v_tpl, 'Monitorar primeiras 48h', 'trafego_pago', 'alta', 9, 'tp_responsible', 6);
END $$;