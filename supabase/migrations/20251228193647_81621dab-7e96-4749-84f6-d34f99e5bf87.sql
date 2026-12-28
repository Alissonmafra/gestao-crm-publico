-- Criar tabela strategy_documents para Escopo, ICP e Persona
CREATE TABLE public.strategy_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('escopo', 'icp', 'persona')),
  title TEXT NOT NULL,
  content JSONB DEFAULT '{}',
  order_index INTEGER DEFAULT 0,
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(account_id, type, title)
);

-- Criar tabela reference_library para Biblioteca de estudos e referências
CREATE TABLE public.reference_library (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'referencia' CHECK (kind IN ('estudo', 'referencia')),
  title TEXT NOT NULL,
  description TEXT,
  url TEXT,
  image_url TEXT,
  tags TEXT[],
  created_by UUID REFERENCES public.profiles(id),
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.strategy_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reference_library ENABLE ROW LEVEL SECURITY;

-- RLS para strategy_documents
-- SELECT: Usuários da account + funcionários com permissão
CREATE POLICY "Usuários podem ver documentos da sua account"
ON public.strategy_documents FOR SELECT
USING (account_id = get_user_account_id());

CREATE POLICY "Funcionários podem ver documentos de clientes gerenciados"
ON public.strategy_documents FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = strategy_documents.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

CREATE POLICY "Admins podem ver todos os documentos"
ON public.strategy_documents FOR SELECT
USING (has_role(auth.uid(), 'admin'));

-- INSERT/UPDATE/DELETE: Somente admins e funcionários
CREATE POLICY "Admins podem gerenciar todos os documentos"
ON public.strategy_documents FOR ALL
USING (has_role(auth.uid(), 'admin'))
WITH CHECK (has_role(auth.uid(), 'admin'));

CREATE POLICY "Funcionários podem criar documentos para clientes gerenciados"
ON public.strategy_documents FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = strategy_documents.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

CREATE POLICY "Funcionários podem atualizar documentos de clientes gerenciados"
ON public.strategy_documents FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = strategy_documents.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

CREATE POLICY "Funcionários podem deletar documentos de clientes gerenciados"
ON public.strategy_documents FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = strategy_documents.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

-- RLS para reference_library
-- SELECT: Usuários da account + funcionários com permissão
CREATE POLICY "Usuários podem ver biblioteca da sua account"
ON public.reference_library FOR SELECT
USING (account_id = get_user_account_id());

CREATE POLICY "Funcionários podem ver biblioteca de clientes gerenciados"
ON public.reference_library FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = reference_library.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

CREATE POLICY "Admins podem ver toda a biblioteca"
ON public.reference_library FOR SELECT
USING (has_role(auth.uid(), 'admin'));

-- INSERT/UPDATE/DELETE: Somente admins e funcionários
CREATE POLICY "Admins podem gerenciar toda a biblioteca"
ON public.reference_library FOR ALL
USING (has_role(auth.uid(), 'admin'))
WITH CHECK (has_role(auth.uid(), 'admin'));

CREATE POLICY "Funcionários podem criar itens na biblioteca de clientes gerenciados"
ON public.reference_library FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = reference_library.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

CREATE POLICY "Funcionários podem atualizar itens na biblioteca de clientes gerenciados"
ON public.reference_library FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = reference_library.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

CREATE POLICY "Funcionários podem deletar itens na biblioteca de clientes gerenciados"
ON public.reference_library FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = reference_library.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

-- Triggers para updated_at
CREATE TRIGGER update_strategy_documents_updated_at
BEFORE UPDATE ON public.strategy_documents
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_reference_library_updated_at
BEFORE UPDATE ON public.reference_library
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();