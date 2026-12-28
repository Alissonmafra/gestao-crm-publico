-- Step 1: Create SECURITY DEFINER functions to avoid RLS recursion
CREATE OR REPLACE FUNCTION public.get_user_account_id()
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT account_id FROM profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.get_user_organization_id()
RETURNS UUID
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id FROM profiles WHERE id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.user_belongs_to_account(_account_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles 
    WHERE id = auth.uid() AND account_id = _account_id
  )
$$;

-- Step 2: Update profiles RLS policies
DROP POLICY IF EXISTS "Usuários podem ver perfis da mesma account" ON profiles;

CREATE POLICY "Usuários podem ver seu próprio perfil" ON profiles
FOR SELECT TO authenticated
USING (id = auth.uid());

CREATE POLICY "Usuários podem ver perfis da mesma account" ON profiles  
FOR SELECT TO authenticated
USING (account_id = get_user_account_id());

CREATE POLICY "Usuários podem criar seu próprio perfil" ON profiles
FOR INSERT TO authenticated
WITH CHECK (id = auth.uid());

-- Step 3: Update leads RLS policies
DROP POLICY IF EXISTS "Usuários podem ver leads da sua account" ON leads;
DROP POLICY IF EXISTS "Usuários podem criar leads na sua account" ON leads;
DROP POLICY IF EXISTS "Usuários podem atualizar leads da sua account" ON leads;
DROP POLICY IF EXISTS "Usuários podem deletar leads da sua account" ON leads;

CREATE POLICY "Usuários podem ver leads da sua account" ON leads
FOR SELECT TO authenticated
USING (account_id = get_user_account_id());

CREATE POLICY "Usuários podem criar leads na sua account" ON leads
FOR INSERT TO authenticated
WITH CHECK (account_id = get_user_account_id());

CREATE POLICY "Usuários podem atualizar leads da sua account" ON leads
FOR UPDATE TO authenticated
USING (account_id = get_user_account_id());

CREATE POLICY "Usuários podem deletar leads da sua account" ON leads
FOR DELETE TO authenticated
USING (account_id = get_user_account_id());

-- Step 4: Update pipeline_stages RLS policies
DROP POLICY IF EXISTS "Usuários podem ver etapas da sua account" ON pipeline_stages;

CREATE POLICY "Usuários podem ver etapas da sua account" ON pipeline_stages
FOR SELECT TO authenticated
USING (account_id = get_user_account_id());

-- Step 5: Update organizations RLS policies
DROP POLICY IF EXISTS "Usuários podem ver sua própria organização" ON organizations;
DROP POLICY IF EXISTS "Admins podem atualizar sua organização" ON organizations;

CREATE POLICY "Usuários podem ver sua própria organização" ON organizations
FOR SELECT TO authenticated
USING (id = get_user_organization_id());

CREATE POLICY "Admins podem atualizar sua organização" ON organizations
FOR UPDATE TO authenticated
USING (id = get_user_organization_id() AND EXISTS (
  SELECT 1 FROM profiles WHERE id = auth.uid() AND role = 'admin'
));

-- Step 6: Update whatsapp_instances RLS policies
DROP POLICY IF EXISTS "Usuários podem ver instâncias da sua account" ON whatsapp_instances;

CREATE POLICY "Usuários podem ver instâncias da sua account" ON whatsapp_instances
FOR SELECT TO authenticated
USING (account_id = get_user_account_id());

-- Step 7: Update handle_new_user trigger to include account_id
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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
  
  -- Create profile WITH account_id
  INSERT INTO public.profiles (id, email, full_name, organization_id, account_id, role)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.email),
    org_id,
    acc_id,
    'user'
  );
  
  RETURN NEW;
END;
$$;