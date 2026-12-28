-- Create accounts table (clientes da Sua Agência)
CREATE TABLE public.accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT UNIQUE NOT NULL,
  owner_email TEXT,
  plan TEXT DEFAULT 'basic',
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Migrate existing organizations to accounts
INSERT INTO public.accounts (id, name, slug, owner_email, created_at, updated_at)
SELECT 
  id,
  name,
  lower(regexp_replace(name, '[^a-zA-Z0-9]+', '-', 'g')) as slug,
  NULL as owner_email,
  created_at,
  updated_at
FROM public.organizations;

-- Add account_id to existing tables
ALTER TABLE public.leads ADD COLUMN account_id UUID REFERENCES public.accounts(id);
ALTER TABLE public.pipeline_stages ADD COLUMN account_id UUID REFERENCES public.accounts(id);
ALTER TABLE public.whatsapp_instances ADD COLUMN account_id UUID REFERENCES public.accounts(id);
ALTER TABLE public.profiles ADD COLUMN account_id UUID REFERENCES public.accounts(id);

-- Migrate data from organization_id to account_id
UPDATE public.leads SET account_id = organization_id;
UPDATE public.pipeline_stages SET account_id = organization_id;
UPDATE public.whatsapp_instances SET account_id = organization_id;
UPDATE public.profiles SET account_id = organization_id;

-- Create indexes for performance
CREATE INDEX idx_leads_account_id ON public.leads(account_id);
CREATE INDEX idx_pipeline_stages_account_id ON public.pipeline_stages(account_id);
CREATE INDEX idx_whatsapp_instances_account_id ON public.whatsapp_instances(account_id);
CREATE INDEX idx_profiles_account_id ON public.profiles(account_id);

-- Create user roles enum
CREATE TYPE public.app_role AS ENUM ('admin', 'user');

-- Create user_roles table (security best practice)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, role)
);

-- Enable RLS on user_roles
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Create security definer function to check roles (prevents RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id UUID, _role app_role)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role = _role
  )
$$;

-- Enable RLS on accounts
ALTER TABLE public.accounts ENABLE ROW LEVEL SECURITY;

-- RLS Policies for accounts
CREATE POLICY "Admins podem ver todas as accounts"
ON public.accounts FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem criar accounts"
ON public.accounts FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem atualizar accounts"
ON public.accounts FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem deletar accounts"
ON public.accounts FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Update RLS policies for leads (usar account_id)
DROP POLICY IF EXISTS "Usuários podem ver leads da sua organização" ON public.leads;
DROP POLICY IF EXISTS "Usuários podem criar leads na sua organização" ON public.leads;
DROP POLICY IF EXISTS "Usuários podem atualizar leads da sua organização" ON public.leads;
DROP POLICY IF EXISTS "Usuários podem deletar leads da sua organização" ON public.leads;

CREATE POLICY "Usuários podem ver leads da sua account"
ON public.leads FOR SELECT
TO authenticated
USING (account_id IN (SELECT account_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Usuários podem criar leads na sua account"
ON public.leads FOR INSERT
TO authenticated
WITH CHECK (account_id IN (SELECT account_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Usuários podem atualizar leads da sua account"
ON public.leads FOR UPDATE
TO authenticated
USING (account_id IN (SELECT account_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Usuários podem deletar leads da sua account"
ON public.leads FOR DELETE
TO authenticated
USING (account_id IN (SELECT account_id FROM public.profiles WHERE id = auth.uid()));

-- Admins podem ver/editar todos os leads
CREATE POLICY "Admins podem ver todos os leads"
ON public.leads FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem criar leads em qualquer account"
ON public.leads FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem atualizar qualquer lead"
ON public.leads FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem deletar qualquer lead"
ON public.leads FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Update RLS policies for pipeline_stages
DROP POLICY IF EXISTS "Usuários podem ver etapas da sua organização" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Admins podem criar etapas na sua organização" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Admins podem atualizar etapas da sua organização" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Admins podem deletar etapas da sua organização" ON public.pipeline_stages;

CREATE POLICY "Usuários podem ver etapas da sua account"
ON public.pipeline_stages FOR SELECT
TO authenticated
USING (account_id IN (SELECT account_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Admins podem criar etapas"
ON public.pipeline_stages FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem atualizar etapas"
ON public.pipeline_stages FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem deletar etapas"
ON public.pipeline_stages FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Update RLS policies for whatsapp_instances
DROP POLICY IF EXISTS "Usuários podem ver instâncias da sua organização" ON public.whatsapp_instances;
DROP POLICY IF EXISTS "Admins podem criar instâncias na sua organização" ON public.whatsapp_instances;
DROP POLICY IF EXISTS "Admins podem atualizar instâncias da sua organização" ON public.whatsapp_instances;
DROP POLICY IF EXISTS "Admins podem deletar instâncias da sua organização" ON public.whatsapp_instances;

CREATE POLICY "Usuários podem ver instâncias da sua account"
ON public.whatsapp_instances FOR SELECT
TO authenticated
USING (account_id IN (SELECT account_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Admins podem criar instâncias"
ON public.whatsapp_instances FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem atualizar instâncias"
ON public.whatsapp_instances FOR UPDATE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem deletar instâncias"
ON public.whatsapp_instances FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Update RLS policies for profiles
DROP POLICY IF EXISTS "Usuários podem ver perfis da mesma organização" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem atualizar seu próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Admins podem criar usuários na sua organização" ON public.profiles;

CREATE POLICY "Usuários podem ver perfis da mesma account"
ON public.profiles FOR SELECT
TO authenticated
USING (account_id IN (SELECT account_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Admins podem ver todos os perfis"
ON public.profiles FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Usuários podem atualizar seu próprio perfil"
ON public.profiles FOR UPDATE
TO authenticated
USING (id = auth.uid());

CREATE POLICY "Admins podem criar perfis"
ON public.profiles FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- RLS policies for user_roles (only admins can manage)
CREATE POLICY "Admins podem ver todas as roles"
ON public.user_roles FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem criar roles"
ON public.user_roles FOR INSERT
TO authenticated
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins podem deletar roles"
ON public.user_roles FOR DELETE
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Trigger to update updated_at on accounts
CREATE TRIGGER update_accounts_updated_at
BEFORE UPDATE ON public.accounts
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();