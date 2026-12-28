
-- Atualizar políticas de pipeline_stages para incluir staff com acesso
DROP POLICY IF EXISTS "Usuários podem ver etapas da sua account" ON public.pipeline_stages;
CREATE POLICY "Usuários podem ver etapas da sua account"
ON public.pipeline_stages FOR SELECT
USING (
  account_id IN (SELECT account_id FROM public.account_users WHERE user_id = auth.uid())
  OR public.user_has_staff_access(account_id)
);

DROP POLICY IF EXISTS "Users podem criar etapas na sua account" ON public.pipeline_stages;
CREATE POLICY "Users podem criar etapas na sua account"
ON public.pipeline_stages FOR INSERT
WITH CHECK (
  account_id IN (SELECT account_id FROM public.account_users WHERE user_id = auth.uid())
  OR public.user_has_staff_access(account_id)
);

DROP POLICY IF EXISTS "Users podem atualizar etapas da sua account" ON public.pipeline_stages;
CREATE POLICY "Users podem atualizar etapas da sua account"
ON public.pipeline_stages FOR UPDATE
USING (
  account_id IN (SELECT account_id FROM public.account_users WHERE user_id = auth.uid())
  OR public.user_has_staff_access(account_id)
);

DROP POLICY IF EXISTS "Users podem deletar etapas da sua account" ON public.pipeline_stages;
CREATE POLICY "Users podem deletar etapas da sua account"
ON public.pipeline_stages FOR DELETE
USING (
  account_id IN (SELECT account_id FROM public.account_users WHERE user_id = auth.uid())
  OR public.user_has_staff_access(account_id)
);
