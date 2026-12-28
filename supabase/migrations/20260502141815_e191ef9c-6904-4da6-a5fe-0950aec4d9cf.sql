
-- Enum de tipo de documento
CREATE TYPE public.playbook_document_type AS ENUM (
  'playbook','procedimento','checklist','treinamento','modelo','referencia'
);

-- Tabela de pastas
CREATE TABLE public.playbook_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  icon text DEFAULT 'Folder',
  color text DEFAULT '#6366f1',
  order_index integer NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Tabela de documentos
CREATE TABLE public.playbook_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folder_id uuid REFERENCES public.playbook_folders(id) ON DELETE SET NULL,
  title text NOT NULL,
  description text,
  drive_url text NOT NULL,
  document_type public.playbook_document_type NOT NULL DEFAULT 'playbook',
  responsible_area task_area,
  tags text[] DEFAULT '{}',
  status text NOT NULL DEFAULT 'ativo',
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT playbook_documents_url_https CHECK (drive_url ~ '^https://'),
  CONSTRAINT playbook_documents_status_chk CHECK (status IN ('ativo','rascunho','arquivado'))
);

CREATE INDEX idx_playbook_documents_folder ON public.playbook_documents(folder_id);
CREATE INDEX idx_playbook_documents_status ON public.playbook_documents(status);

-- Tabela de permissões individuais
CREATE TABLE public.playbook_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE,
  can_create boolean NOT NULL DEFAULT false,
  can_edit boolean NOT NULL DEFAULT false,
  can_delete boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Triggers updated_at
CREATE TRIGGER trg_playbook_folders_updated
  BEFORE UPDATE ON public.playbook_folders
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER trg_playbook_documents_updated
  BEFORE UPDATE ON public.playbook_documents
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Função: pode gerenciar (criar/editar) playbooks?
CREATE OR REPLACE FUNCTION public.can_manage_playbooks(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    public.has_role(_user_id, 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.agency_staff
      WHERE user_id = _user_id AND is_active = true
        AND role IN ('owner','admin')
    )
    OR EXISTS (
      SELECT 1 FROM public.playbook_permissions
      WHERE user_id = _user_id AND (can_create OR can_edit)
    );
$$;

-- Função: pode deletar?
CREATE OR REPLACE FUNCTION public.can_delete_playbooks(_user_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT
    public.has_role(_user_id, 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.agency_staff
      WHERE user_id = _user_id AND is_active = true
        AND role IN ('owner','admin')
    )
    OR EXISTS (
      SELECT 1 FROM public.playbook_permissions
      WHERE user_id = _user_id AND can_delete = true
    );
$$;

-- RLS
ALTER TABLE public.playbook_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playbook_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.playbook_permissions ENABLE ROW LEVEL SECURITY;

-- Policies playbook_folders
CREATE POLICY "Agency members view folders"
ON public.playbook_folders FOR SELECT TO authenticated
USING (public.is_agency_member());

CREATE POLICY "Managers insert folders"
ON public.playbook_folders FOR INSERT TO authenticated
WITH CHECK (public.can_manage_playbooks(auth.uid()));

CREATE POLICY "Managers update folders"
ON public.playbook_folders FOR UPDATE TO authenticated
USING (public.can_manage_playbooks(auth.uid()));

CREATE POLICY "Deleters delete folders"
ON public.playbook_folders FOR DELETE TO authenticated
USING (public.can_delete_playbooks(auth.uid()));

-- Policies playbook_documents
CREATE POLICY "Agency members view documents"
ON public.playbook_documents FOR SELECT TO authenticated
USING (
  public.is_agency_member()
  AND (
    status = 'ativo'
    OR public.can_manage_playbooks(auth.uid())
  )
);

CREATE POLICY "Managers insert documents"
ON public.playbook_documents FOR INSERT TO authenticated
WITH CHECK (public.can_manage_playbooks(auth.uid()));

CREATE POLICY "Managers update documents"
ON public.playbook_documents FOR UPDATE TO authenticated
USING (public.can_manage_playbooks(auth.uid()));

CREATE POLICY "Deleters delete documents"
ON public.playbook_documents FOR DELETE TO authenticated
USING (public.can_delete_playbooks(auth.uid()));

-- Policies playbook_permissions (apenas admin global gerencia; staff vê o próprio)
CREATE POLICY "Admins manage permissions"
ON public.playbook_permissions FOR ALL TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Staff view own permissions"
ON public.playbook_permissions FOR SELECT TO authenticated
USING (user_id = auth.uid());

-- Seed pastas iniciais
INSERT INTO public.playbook_folders (name, description, icon, color, order_index) VALUES
  ('Social Media',     'Playbooks e processos para gestão de redes sociais',     'Megaphone',    '#ec4899', 0),
  ('Gestor de Tráfego','Procedimentos de campanhas pagas Meta e Google',          'TrendingUp',   '#3b82f6', 1),
  ('Vídeo Maker',      'Modelos, briefings e checklists de produção de vídeo',    'Video',        '#a855f7', 2),
  ('Designer',         'Padrões visuais, identidade e processos de design',       'Palette',      '#f97316', 3),
  ('Success Customer', 'Processos de relacionamento e sucesso do cliente',        'Heart',        '#ef4444', 4),
  ('Comercial',        'Playbooks de vendas, qualificação e fechamento',          'Briefcase',    '#10b981', 5),
  ('Onboarding',       'Materiais de integração de novos clientes e equipe',      'Rocket',       '#06b6d4', 6),
  ('Financeiro',       'Procedimentos financeiros e cobrança',                    'DollarSign',   '#84cc16', 7),
  ('Processos Internos','Documentação de processos operacionais da agência',      'Settings',     '#6366f1', 8);
