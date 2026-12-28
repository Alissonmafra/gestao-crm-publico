CREATE OR REPLACE FUNCTION public.current_profile_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.role FROM public.profiles p WHERE p.id = auth.uid()
$$;

CREATE OR REPLACE FUNCTION public.current_profile_account_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.account_id FROM public.profiles p WHERE p.id = auth.uid()
$$;

REVOKE EXECUTE ON FUNCTION public.current_profile_role() FROM anon;
REVOKE EXECUTE ON FUNCTION public.current_profile_account_id() FROM anon;

DROP POLICY IF EXISTS "Usuários podem atualizar seu próprio perfil" ON public.profiles;
CREATE POLICY "Usuários podem atualizar seu próprio perfil"
ON public.profiles FOR UPDATE TO authenticated
USING (id = auth.uid())
WITH CHECK (
  id = auth.uid()
  AND role IS NOT DISTINCT FROM public.current_profile_role()
  AND account_id IS NOT DISTINCT FROM public.current_profile_account_id()
);

DROP POLICY IF EXISTS "Usuários podem atualizar posts da sua account" ON public.social_posts;
CREATE POLICY "Usuários podem atualizar posts da sua account"
ON public.social_posts FOR UPDATE TO authenticated
USING (account_id = get_user_account_id())
WITH CHECK (account_id = get_user_account_id());