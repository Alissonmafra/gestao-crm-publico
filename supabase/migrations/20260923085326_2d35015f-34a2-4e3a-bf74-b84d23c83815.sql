-- social_posts: incluir acesso total para owner/admin da agência
DROP POLICY IF EXISTS "Funcionários da agência podem ver posts de clientes gerenciad" ON public.social_posts;
CREATE POLICY "Funcionários da agência podem ver posts de clientes gerenciad"
ON public.social_posts FOR SELECT
USING (
  public.user_has_staff_access(account_id)
  OR EXISTS (
    SELECT 1 FROM public.staff_client_permissions scp
    JOIN public.agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = social_posts.account_id
      AND ast.user_id = auth.uid() AND ast.is_active = true AND scp.can_calendar = true
  )
);

DROP POLICY IF EXISTS "Funcionários da agência podem atualizar posts de clientes ger" ON public.social_posts;
CREATE POLICY "Funcionários da agência podem atualizar posts de clientes ger"
ON public.social_posts FOR UPDATE
USING (
  public.user_has_staff_access(account_id)
  OR EXISTS (
    SELECT 1 FROM public.staff_client_permissions scp
    JOIN public.agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = social_posts.account_id
      AND ast.user_id = auth.uid() AND ast.is_active = true AND scp.can_calendar = true
  )
);

DROP POLICY IF EXISTS "Funcionários da agência podem deletar posts de clientes geren" ON public.social_posts;
CREATE POLICY "Funcionários da agência podem deletar posts de clientes geren"
ON public.social_posts FOR DELETE
USING (
  public.user_has_staff_access(account_id)
  OR EXISTS (
    SELECT 1 FROM public.staff_client_permissions scp
    JOIN public.agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = social_posts.account_id
      AND ast.user_id = auth.uid() AND ast.is_active = true AND scp.can_calendar = true
  )
);

DROP POLICY IF EXISTS "Funcionários da agência podem criar posts para clientes geren" ON public.social_posts;
CREATE POLICY "Funcionários da agência podem criar posts para clientes geren"
ON public.social_posts FOR INSERT
WITH CHECK (
  public.user_has_staff_access(account_id)
  OR EXISTS (
    SELECT 1 FROM public.staff_client_permissions scp
    JOIN public.agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = social_posts.account_id
      AND ast.user_id = auth.uid() AND ast.is_active = true AND scp.can_calendar = true
  )
);

-- social_post_comments: mesma liberação
DROP POLICY IF EXISTS "Funcionários da agência podem ver comentários de clientes" ON public.social_post_comments;
CREATE POLICY "Funcionários da agência podem ver comentários de clientes"
ON public.social_post_comments FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.social_posts sp
    WHERE sp.id = social_post_comments.post_id
      AND public.user_has_staff_access(sp.account_id)
  )
  OR EXISTS (
    SELECT 1 FROM public.social_posts sp
    JOIN public.staff_client_permissions scp ON scp.account_id = sp.account_id
    JOIN public.agency_staff ast ON ast.id = scp.staff_id
    WHERE sp.id = social_post_comments.post_id
      AND ast.user_id = auth.uid() AND ast.is_active = true AND scp.can_calendar = true
  )
);
