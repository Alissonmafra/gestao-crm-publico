-- Allow users to see their own roles
CREATE POLICY "Usuários podem ver suas próprias roles"
ON public.user_roles 
FOR SELECT
TO authenticated
USING (user_id = auth.uid());