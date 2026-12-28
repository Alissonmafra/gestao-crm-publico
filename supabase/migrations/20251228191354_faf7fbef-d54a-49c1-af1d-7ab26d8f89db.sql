
-- Adicionar policy para funcionários da agência acessarem social_posts
CREATE POLICY "Funcionários da agência podem ver posts de clientes gerenciados"
ON public.social_posts
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = social_posts.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

-- Adicionar policy para funcionários da agência atualizarem posts
CREATE POLICY "Funcionários da agência podem atualizar posts de clientes gerenciados"
ON public.social_posts
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = social_posts.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

-- Adicionar policy para funcionários da agência criarem posts
CREATE POLICY "Funcionários da agência podem criar posts para clientes gerenciados"
ON public.social_posts
FOR INSERT
WITH CHECK (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = social_posts.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);

-- Adicionar policy para funcionários da agência deletarem posts
CREATE POLICY "Funcionários da agência podem deletar posts de clientes gerenciados"
ON public.social_posts
FOR DELETE
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = social_posts.account_id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
    AND scp.can_calendar = true
  )
);
