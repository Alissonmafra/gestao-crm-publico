
-- Helper function: checa se o usuário atual é staff ativo com acesso à account
CREATE OR REPLACE FUNCTION public.user_has_staff_access(_account_id uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.agency_staff s
    LEFT JOIN public.staff_client_permissions p ON p.staff_id = s.id
    WHERE s.user_id = auth.uid()
      AND s.is_active = true
      AND (
        s.role IN ('owner','admin')
        OR p.account_id = _account_id
      )
  );
$$;

-- LEADS
DROP POLICY IF EXISTS "Usuários podem ver leads da sua account" ON public.leads;
CREATE POLICY "Usuários podem ver leads da sua account"
ON public.leads FOR SELECT TO authenticated
USING (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

DROP POLICY IF EXISTS "Usuários podem atualizar leads da sua account" ON public.leads;
CREATE POLICY "Usuários podem atualizar leads da sua account"
ON public.leads FOR UPDATE TO authenticated
USING (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

DROP POLICY IF EXISTS "Usuários podem deletar leads da sua account" ON public.leads;
CREATE POLICY "Usuários podem deletar leads da sua account"
ON public.leads FOR DELETE TO authenticated
USING (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

DROP POLICY IF EXISTS "Usuários podem criar leads na sua account" ON public.leads;
CREATE POLICY "Usuários podem criar leads na sua account"
ON public.leads FOR INSERT TO authenticated
WITH CHECK (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

-- LEAD_INTERACTIONS
DROP POLICY IF EXISTS "Usuarios podem ver interacoes da sua account" ON public.lead_interactions;
CREATE POLICY "Usuarios podem ver interacoes da sua account"
ON public.lead_interactions FOR SELECT
USING (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

DROP POLICY IF EXISTS "Usuarios podem criar interacoes na sua account" ON public.lead_interactions;
CREATE POLICY "Usuarios podem criar interacoes na sua account"
ON public.lead_interactions FOR INSERT
WITH CHECK (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

-- LEAD_OBSERVATIONS
DROP POLICY IF EXISTS "Users can view observations of their account" ON public.lead_observations;
CREATE POLICY "Users can view observations of their account"
ON public.lead_observations FOR SELECT TO authenticated
USING (user_belongs_to_account(account_id) OR has_role(auth.uid(),'admin'::app_role) OR public.user_has_staff_access(account_id));

DROP POLICY IF EXISTS "Users can insert observations in their account" ON public.lead_observations;
CREATE POLICY "Users can insert observations in their account"
ON public.lead_observations FOR INSERT TO authenticated
WITH CHECK (user_belongs_to_account(account_id) OR has_role(auth.uid(),'admin'::app_role) OR public.user_has_staff_access(account_id));

-- LEAD_ATTACHMENTS
DROP POLICY IF EXISTS "Usuários podem ver anexos da sua account" ON public.lead_attachments;
CREATE POLICY "Usuários podem ver anexos da sua account"
ON public.lead_attachments FOR SELECT
USING (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

DROP POLICY IF EXISTS "Usuários podem criar anexos na sua account" ON public.lead_attachments;
CREATE POLICY "Usuários podem criar anexos na sua account"
ON public.lead_attachments FOR INSERT
WITH CHECK (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

DROP POLICY IF EXISTS "Usuários podem deletar anexos da sua account" ON public.lead_attachments;
CREATE POLICY "Usuários podem deletar anexos da sua account"
ON public.lead_attachments FOR DELETE
USING (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

-- LEAD_INTEREST_OPTIONS / LEAD_NICHE_OPTIONS (visualização)
DROP POLICY IF EXISTS "Usuários podem ver opções de interesse da sua account" ON public.lead_interest_options;
CREATE POLICY "Usuários podem ver opções de interesse da sua account"
ON public.lead_interest_options FOR SELECT
USING (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));

DROP POLICY IF EXISTS "Usuários podem ver opções de nicho da sua account" ON public.lead_niche_options;
CREATE POLICY "Usuários podem ver opções de nicho da sua account"
ON public.lead_niche_options FOR SELECT
USING (account_id = get_user_account_id() OR public.user_has_staff_access(account_id));
