-- Permitir que funcionários da agência vejam accounts onde têm permissão
CREATE POLICY "Funcionários podem ver accounts com permissão"
ON public.accounts
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM staff_client_permissions scp
    INNER JOIN agency_staff ast ON ast.id = scp.staff_id
    WHERE scp.account_id = accounts.id
    AND ast.user_id = auth.uid()
    AND ast.is_active = true
  )
);