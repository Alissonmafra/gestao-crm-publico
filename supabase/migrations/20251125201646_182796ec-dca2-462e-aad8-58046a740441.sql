-- Criar enum para roles dentro da empresa
CREATE TYPE public.account_role AS ENUM ('owner', 'admin', 'member');

-- Criar tabela de vínculo usuário ↔ empresa
CREATE TABLE public.account_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.account_role DEFAULT 'member',
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE (account_id, user_id)
);

-- Habilitar RLS
ALTER TABLE public.account_users ENABLE ROW LEVEL SECURITY;

-- Adicionar default_account_id em profiles
ALTER TABLE public.profiles 
ADD COLUMN default_account_id UUID REFERENCES public.accounts(id);

-- Função SECURITY DEFINER para verificar se usuário é owner/admin de uma account
CREATE OR REPLACE FUNCTION public.is_account_admin(_account_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.account_users
    WHERE user_id = auth.uid()
      AND account_id = _account_id
      AND role IN ('owner', 'admin')
  )
$$;

-- Função SECURITY DEFINER para pegar accounts do usuário
CREATE OR REPLACE FUNCTION public.get_user_accounts()
RETURNS SETOF UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT account_id
  FROM public.account_users
  WHERE user_id = auth.uid()
$$;

-- Policies para account_users
-- Super admins podem ver tudo
CREATE POLICY "Super admins podem ver todos account_users"
ON public.account_users
FOR SELECT
USING (has_role(auth.uid(), 'admin'::app_role));

-- Usuários podem ver membros das accounts que pertencem
CREATE POLICY "Usuários podem ver membros da mesma account"
ON public.account_users
FOR SELECT
USING (account_id IN (SELECT get_user_accounts()));

-- Owners/admins podem criar novos membros
CREATE POLICY "Owners/admins podem criar membros"
ON public.account_users
FOR INSERT
WITH CHECK (is_account_admin(account_id));

-- Owners/admins podem atualizar membros
CREATE POLICY "Owners/admins podem atualizar membros"
ON public.account_users
FOR UPDATE
USING (is_account_admin(account_id));

-- Owners/admins podem deletar membros
CREATE POLICY "Owners/admins podem deletar membros"
ON public.account_users
FOR DELETE
USING (is_account_admin(account_id));

-- Super admins podem fazer tudo
CREATE POLICY "Super admins podem gerenciar account_users"
ON public.account_users
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role));

-- Atualizar trigger handle_new_user para setar default_account_id
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  org_id UUID;
  org_name TEXT;
  acc_id UUID;
BEGIN
  -- Get default account (or create one if needed)
  SELECT id INTO acc_id FROM accounts LIMIT 1;
  
  -- If no account exists, create a default one
  IF acc_id IS NULL THEN
    INSERT INTO accounts (name, slug, owner_email)
    VALUES ('Default Account', 'default', NEW.email)
    RETURNING id INTO acc_id;
  END IF;
  
  -- Get organization name from metadata
  org_name := COALESCE(
    NEW.raw_user_meta_data->>'organization_name',
    'Organização de ' || SPLIT_PART(NEW.email, '@', 1)
  );
  
  -- Create organization
  INSERT INTO public.organizations (name)
  VALUES (org_name)
  RETURNING id INTO org_id;
  
  -- Create profile WITH account_id AND default_account_id
  INSERT INTO public.profiles (id, email, full_name, organization_id, account_id, default_account_id, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    org_id,
    acc_id,
    acc_id, -- default_account_id = account_id
    'user'
  );
  
  RETURN NEW;
END;
$function$;