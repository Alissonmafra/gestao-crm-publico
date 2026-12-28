-- =====================================================
-- FASE 1: Sistema de Calendário de Conteúdo Social
-- =====================================================

-- 1. Criar Enums para Status
-- =====================================================

-- Enum para status de workflow interno
CREATE TYPE public.post_status AS ENUM (
  'em_briefing',
  'roteiro',
  'em_producao',
  'aguardando_aprovacao',
  'aprovado',
  'reprovado',
  'agendado',
  'publicado'
);

-- Enum para status de aprovação do cliente
CREATE TYPE public.client_approval_status AS ENUM (
  'pendente',
  'aprovado',
  'reprovado'
);

-- 2. Criar Tabela social_posts
-- =====================================================

CREATE TABLE public.social_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  
  -- Informações básicas
  title text NOT NULL,
  channel text NOT NULL, -- Instagram, Facebook, YouTube, TikTok, Blog
  retina text, -- Relacionamento, Engajamento, Transformação
  editorial_line text, -- Linha editorial
  format text, -- Reels, Carrossel, Story, Feed
  form text, -- Vídeo, Imagem, Texto
  
  -- Agendamento
  publish_date date NOT NULL,
  publish_time time,
  
  -- Status
  status post_status NOT NULL DEFAULT 'em_briefing',
  client_approval_status client_approval_status NOT NULL DEFAULT 'pendente',
  client_approval_at timestamp with time zone,
  client_approved_by uuid REFERENCES public.profiles(id),
  
  -- Links externos
  drive_folder_url text,
  assets_url text, -- Canva, Figma, etc.
  
  -- Conteúdo
  caption text,
  notes text,
  
  -- Responsáveis
  responsible_id uuid REFERENCES public.profiles(id),
  created_by uuid REFERENCES public.profiles(id),
  
  -- Timestamps
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Criar índices para melhor performance
CREATE INDEX idx_social_posts_account_id ON public.social_posts(account_id);
CREATE INDEX idx_social_posts_publish_date ON public.social_posts(publish_date);
CREATE INDEX idx_social_posts_status ON public.social_posts(status);
CREATE INDEX idx_social_posts_client_approval_status ON public.social_posts(client_approval_status);

-- Trigger para atualizar updated_at automaticamente
CREATE TRIGGER update_social_posts_updated_at
  BEFORE UPDATE ON public.social_posts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

-- 3. Criar Tabela social_post_comments
-- =====================================================

CREATE TABLE public.social_post_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.social_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id),
  author_role text NOT NULL DEFAULT 'cliente', -- 'cliente' ou 'agencia'
  message text NOT NULL,
  is_internal boolean NOT NULL DEFAULT false, -- Se true, só a equipe Agência vê
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

-- Criar índices
CREATE INDEX idx_social_post_comments_post_id ON public.social_post_comments(post_id);
CREATE INDEX idx_social_post_comments_author_id ON public.social_post_comments(author_id);

-- 4. Políticas RLS para social_posts
-- =====================================================

ALTER TABLE public.social_posts ENABLE ROW LEVEL SECURITY;

-- Super admins podem gerenciar todos os posts
CREATE POLICY "Admins podem gerenciar todos os posts"
ON public.social_posts FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Usuários podem ver posts da sua account
CREATE POLICY "Usuários podem ver posts da sua account"
ON public.social_posts FOR SELECT
USING (account_id = get_user_account_id());

-- Usuários podem criar posts na sua account
CREATE POLICY "Usuários podem criar posts na sua account"
ON public.social_posts FOR INSERT
WITH CHECK (account_id = get_user_account_id());

-- Usuários podem atualizar posts da sua account
CREATE POLICY "Usuários podem atualizar posts da sua account"
ON public.social_posts FOR UPDATE
USING (account_id = get_user_account_id());

-- Usuários podem deletar posts da sua account
CREATE POLICY "Usuários podem deletar posts da sua account"
ON public.social_posts FOR DELETE
USING (account_id = get_user_account_id());

-- 5. Políticas RLS para social_post_comments
-- =====================================================

ALTER TABLE public.social_post_comments ENABLE ROW LEVEL SECURITY;

-- Super admins podem gerenciar todos os comentários (incluindo internos)
CREATE POLICY "Admins podem gerenciar todos os comentários"
ON public.social_post_comments FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Usuários podem ver comentários NÃO internos dos posts da sua account
CREATE POLICY "Usuários podem ver comentários da sua account"
ON public.social_post_comments FOR SELECT
USING (
  is_internal = false AND
  EXISTS (
    SELECT 1 FROM public.social_posts sp
    WHERE sp.id = social_post_comments.post_id
    AND sp.account_id = get_user_account_id()
  )
);

-- Usuários podem criar comentários nos posts da sua account
CREATE POLICY "Usuários podem criar comentários na sua account"
ON public.social_post_comments FOR INSERT
WITH CHECK (
  author_id = auth.uid() AND
  EXISTS (
    SELECT 1 FROM public.social_posts sp
    WHERE sp.id = social_post_comments.post_id
    AND sp.account_id = get_user_account_id()
  )
);

-- Usuários podem atualizar seus próprios comentários
CREATE POLICY "Usuários podem atualizar seus comentários"
ON public.social_post_comments FOR UPDATE
USING (
  author_id = auth.uid() AND
  EXISTS (
    SELECT 1 FROM public.social_posts sp
    WHERE sp.id = social_post_comments.post_id
    AND sp.account_id = get_user_account_id()
  )
);

-- Usuários podem deletar seus próprios comentários
CREATE POLICY "Usuários podem deletar seus comentários"
ON public.social_post_comments FOR DELETE
USING (
  author_id = auth.uid() AND
  EXISTS (
    SELECT 1 FROM public.social_posts sp
    WHERE sp.id = social_post_comments.post_id
    AND sp.account_id = get_user_account_id()
  )
);