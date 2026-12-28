-- Add INSERT policy for regular account users
CREATE POLICY "Usuários podem criar itens na biblioteca da sua account"
ON public.reference_library
FOR INSERT
WITH CHECK (account_id = public.get_user_account_id());

-- Add UPDATE policy for regular account users
CREATE POLICY "Usuários podem atualizar itens na biblioteca da sua account"
ON public.reference_library
FOR UPDATE
USING (account_id = public.get_user_account_id());

-- Add DELETE policy for regular account users
CREATE POLICY "Usuários podem deletar itens na biblioteca da sua account"
ON public.reference_library
FOR DELETE
USING (account_id = public.get_user_account_id());