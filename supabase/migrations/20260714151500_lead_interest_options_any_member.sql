-- lead_interest_options restringia INSERT/UPDATE/DELETE a owner/admin da conta
-- (is_account_admin), diferente da tabela irmã lead_niche_options, que sempre
-- liberou para qualquer membro da conta. Não há motivo de segurança registrado
-- pra essa diferença (ao contrário do whatsapp_instances, que guarda um token de
-- API) — é uma opção de cadastro/lead comum. Alinha com o padrão de
-- lead_niche_options e com a própria policy de SELECT já vigente na tabela.

DROP POLICY IF EXISTS "Account admins podem criar opções de interesse" ON public.lead_interest_options;
DROP POLICY IF EXISTS "Account admins podem atualizar opções de interesse" ON public.lead_interest_options;
DROP POLICY IF EXISTS "Account admins podem deletar opções de interesse" ON public.lead_interest_options;

CREATE POLICY "Usuários podem criar opções de interesse na sua account"
ON public.lead_interest_options FOR INSERT
WITH CHECK (account_id = public.get_user_account_id() OR public.user_has_staff_access(account_id));

CREATE POLICY "Usuários podem atualizar opções de interesse da sua account"
ON public.lead_interest_options FOR UPDATE
USING (account_id = public.get_user_account_id() OR public.user_has_staff_access(account_id));

CREATE POLICY "Usuários podem deletar opções de interesse da sua account"
ON public.lead_interest_options FOR DELETE
USING (account_id = public.get_user_account_id() OR public.user_has_staff_access(account_id));
