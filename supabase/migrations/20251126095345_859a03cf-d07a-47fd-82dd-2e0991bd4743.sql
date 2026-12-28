-- Drop existing restrictive policies
DROP POLICY IF EXISTS "Usuários podem ver instâncias da sua account" ON public.whatsapp_instances;
DROP POLICY IF EXISTS "Admins podem criar instâncias" ON public.whatsapp_instances;
DROP POLICY IF EXISTS "Admins podem atualizar instâncias" ON public.whatsapp_instances;
DROP POLICY IF EXISTS "Admins podem deletar instâncias" ON public.whatsapp_instances;

-- Super admins (Sua Agência) podem gerenciar todas as instâncias
CREATE POLICY "super_admin manage all whatsapp instances"
ON public.whatsapp_instances
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Clientes podem gerenciar instâncias do próprio account
CREATE POLICY "account users manage their whatsapp instances"
ON public.whatsapp_instances
FOR ALL
USING (
  EXISTS (
    SELECT 1 FROM account_users au
    WHERE au.account_id = whatsapp_instances.account_id
      AND au.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM account_users au
    WHERE au.account_id = whatsapp_instances.account_id
      AND au.user_id = auth.uid()
  )
);