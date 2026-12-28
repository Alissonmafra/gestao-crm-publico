-- Criar política RLS para usuários verem contas às quais estão vinculados
CREATE POLICY "Usuários podem ver contas vinculadas"
ON accounts
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM account_users au
    WHERE au.account_id = accounts.id
    AND au.user_id = auth.uid()
  )
);