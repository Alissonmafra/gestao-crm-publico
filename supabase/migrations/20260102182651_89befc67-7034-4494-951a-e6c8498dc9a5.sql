-- Add RLS policies for agency staff to manage comments on client posts

-- Policy for INSERT: Agency staff can create comments on posts for clients they manage
CREATE POLICY "Funcionários da agência podem criar comentários"
ON public.social_post_comments
FOR INSERT
WITH CHECK (
  author_id = auth.uid() 
  AND EXISTS (
    SELECT 1 
    FROM social_posts sp
    JOIN staff_client_permissions scp ON scp.account_id = sp.account_id
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE sp.id = social_post_comments.post_id
      AND ast.user_id = auth.uid()
      AND ast.is_active = true
      AND scp.can_calendar = true
  )
);

-- Policy for SELECT: Agency staff can view comments on posts for clients they manage
CREATE POLICY "Funcionários da agência podem ver comentários de clientes"
ON public.social_post_comments
FOR SELECT
USING (
  EXISTS (
    SELECT 1 
    FROM social_posts sp
    JOIN staff_client_permissions scp ON scp.account_id = sp.account_id
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE sp.id = social_post_comments.post_id
      AND ast.user_id = auth.uid()
      AND ast.is_active = true
      AND scp.can_calendar = true
  )
);

-- Policy for UPDATE: Agency staff can update their own comments on client posts
CREATE POLICY "Funcionários da agência podem atualizar seus comentários"
ON public.social_post_comments
FOR UPDATE
USING (
  author_id = auth.uid()
  AND EXISTS (
    SELECT 1 
    FROM social_posts sp
    JOIN staff_client_permissions scp ON scp.account_id = sp.account_id
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE sp.id = social_post_comments.post_id
      AND ast.user_id = auth.uid()
      AND ast.is_active = true
      AND scp.can_calendar = true
  )
);

-- Policy for DELETE: Agency staff can delete their own comments on client posts
CREATE POLICY "Funcionários da agência podem deletar seus comentários"
ON public.social_post_comments
FOR DELETE
USING (
  author_id = auth.uid()
  AND EXISTS (
    SELECT 1 
    FROM social_posts sp
    JOIN staff_client_permissions scp ON scp.account_id = sp.account_id
    JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE sp.id = social_post_comments.post_id
      AND ast.user_id = auth.uid()
      AND ast.is_active = true
      AND scp.can_calendar = true
  )
);