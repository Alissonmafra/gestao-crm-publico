-- Create organizations table
CREATE TABLE public.organizations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS on organizations
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

-- Add organization_id to profiles
ALTER TABLE public.profiles ADD COLUMN organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;

-- Add organization_id to leads
ALTER TABLE public.leads ADD COLUMN organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;

-- Add organization_id to pipeline_stages
ALTER TABLE public.pipeline_stages ADD COLUMN organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;

-- Add organization_id to whatsapp_instances
ALTER TABLE public.whatsapp_instances ADD COLUMN organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE;

-- Add role to profiles (admin can manage users in their org)
ALTER TABLE public.profiles ADD COLUMN role TEXT NOT NULL DEFAULT 'user';

-- Create index for better performance
CREATE INDEX idx_profiles_organization_id ON public.profiles(organization_id);
CREATE INDEX idx_leads_organization_id ON public.leads(organization_id);
CREATE INDEX idx_pipeline_stages_organization_id ON public.pipeline_stages(organization_id);
CREATE INDEX idx_whatsapp_instances_organization_id ON public.whatsapp_instances(organization_id);

-- Update the handle_new_user function to create organization for first user
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  org_id UUID;
  org_name TEXT;
BEGIN
  -- Get organization name from metadata or use email domain
  org_name := COALESCE(
    NEW.raw_user_meta_data->>'organization_name',
    'Organização de ' || SPLIT_PART(NEW.email, '@', 1)
  );
  
  -- Create a new organization for this user
  INSERT INTO public.organizations (name)
  VALUES (org_name)
  RETURNING id INTO org_id;
  
  -- Create profile with organization
  INSERT INTO public.profiles (id, email, full_name, organization_id, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    org_id,
    'admin' -- First user is always admin
  );
  
  RETURN NEW;
END;
$$;

-- Create trigger for updated_at on organizations
CREATE TRIGGER update_organizations_updated_at
BEFORE UPDATE ON public.organizations
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- RLS Policies for organizations
CREATE POLICY "Usuários podem ver sua própria organização"
ON public.organizations
FOR SELECT
USING (id IN (SELECT organization_id FROM public.profiles WHERE id = auth.uid()));

CREATE POLICY "Admins podem atualizar sua organização"
ON public.organizations
FOR UPDATE
USING (
  id IN (
    SELECT organization_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- Update RLS policies for profiles
DROP POLICY IF EXISTS "Usuários autenticados podem visualizar perfis" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem atualizar seu próprio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Usuários podem inserir seu próprio perfil" ON public.profiles;

CREATE POLICY "Usuários podem ver perfis da mesma organização"
ON public.profiles
FOR SELECT
USING (
  organization_id IN (
    SELECT organization_id FROM public.profiles WHERE id = auth.uid()
  )
);

CREATE POLICY "Usuários podem atualizar seu próprio perfil"
ON public.profiles
FOR UPDATE
USING (id = auth.uid());

CREATE POLICY "Admins podem criar usuários na sua organização"
ON public.profiles
FOR INSERT
WITH CHECK (
  organization_id IN (
    SELECT organization_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- Update RLS policies for leads
DROP POLICY IF EXISTS "Usuários autenticados podem visualizar leads" ON public.leads;
DROP POLICY IF EXISTS "Usuários autenticados podem criar leads" ON public.leads;
DROP POLICY IF EXISTS "Usuários autenticados podem atualizar leads" ON public.leads;
DROP POLICY IF EXISTS "Usuários autenticados podem deletar leads" ON public.leads;

CREATE POLICY "Usuários podem ver leads da sua organização"
ON public.leads
FOR SELECT
USING (
  organization_id IN (
    SELECT organization_id FROM public.profiles WHERE id = auth.uid()
  )
);

CREATE POLICY "Usuários podem criar leads na sua organização"
ON public.leads
FOR INSERT
WITH CHECK (
  organization_id IN (
    SELECT organization_id FROM public.profiles WHERE id = auth.uid()
  )
);

CREATE POLICY "Usuários podem atualizar leads da sua organização"
ON public.leads
FOR UPDATE
USING (
  organization_id IN (
    SELECT organization_id FROM public.profiles WHERE id = auth.uid()
  )
);

CREATE POLICY "Usuários podem deletar leads da sua organização"
ON public.leads
FOR DELETE
USING (
  organization_id IN (
    SELECT organization_id FROM public.profiles WHERE id = auth.uid()
  )
);

-- Update RLS policies for pipeline_stages
DROP POLICY IF EXISTS "Usuários autenticados podem visualizar etapas" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Usuários autenticados podem criar etapas" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Usuários autenticados podem atualizar etapas" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Usuários autenticados podem deletar etapas" ON public.pipeline_stages;

CREATE POLICY "Usuários podem ver etapas da sua organização"
ON public.pipeline_stages
FOR SELECT
USING (
  organization_id IN (
    SELECT organization_id FROM public.profiles WHERE id = auth.uid()
  )
);

CREATE POLICY "Admins podem criar etapas na sua organização"
ON public.pipeline_stages
FOR INSERT
WITH CHECK (
  organization_id IN (
    SELECT organization_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  )
);

CREATE POLICY "Admins podem atualizar etapas da sua organização"
ON public.pipeline_stages
FOR UPDATE
USING (
  organization_id IN (
    SELECT organization_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  )
);

CREATE POLICY "Admins podem deletar etapas da sua organização"
ON public.pipeline_stages
FOR DELETE
USING (
  organization_id IN (
    SELECT organization_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  )
);

-- Update RLS policies for whatsapp_instances
DROP POLICY IF EXISTS "Usuários autenticados podem visualizar instâncias" ON public.whatsapp_instances;
DROP POLICY IF EXISTS "Usuários autenticados podem criar instâncias" ON public.whatsapp_instances;
DROP POLICY IF EXISTS "Usuários autenticados podem atualizar instâncias" ON public.whatsapp_instances;
DROP POLICY IF EXISTS "Usuários autenticados podem deletar instâncias" ON public.whatsapp_instances;

CREATE POLICY "Usuários podem ver instâncias da sua organização"
ON public.whatsapp_instances
FOR SELECT
USING (
  organization_id IN (
    SELECT organization_id FROM public.profiles WHERE id = auth.uid()
  )
);

CREATE POLICY "Admins podem criar instâncias na sua organização"
ON public.whatsapp_instances
FOR INSERT
WITH CHECK (
  organization_id IN (
    SELECT organization_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  )
);

CREATE POLICY "Admins podem atualizar instâncias da sua organização"
ON public.whatsapp_instances
FOR UPDATE
USING (
  organization_id IN (
    SELECT organization_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  )
);

CREATE POLICY "Admins podem deletar instâncias da sua organização"
ON public.whatsapp_instances
FOR DELETE
USING (
  organization_id IN (
    SELECT organization_id 
    FROM public.profiles 
    WHERE id = auth.uid() AND role = 'admin'
  )
);