-- A migration de 2026-06-21 restringiu a gestão de whatsapp_instances a
-- owner/admin da conta do cliente, pra evitar que membros comuns vissem o
-- token de API. Na prática isso impede o próprio cliente (quando o usuário
-- que opera o WhatsApp não é o owner original da conta) de conectar o
-- WhatsApp. Alisson confirmou que o cliente precisa dessa autonomia — volta
-- a liberar para qualquer membro vinculado à conta (account_users), como
-- era antes do endurecimento.

DROP POLICY IF EXISTS "Account admins manage whatsapp instances" ON public.whatsapp_instances;

CREATE POLICY "Account members manage whatsapp instances"
ON public.whatsapp_instances
FOR ALL
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.account_users au
    WHERE au.account_id = whatsapp_instances.account_id
      AND au.user_id = auth.uid()
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM public.account_users au
    WHERE au.account_id = whatsapp_instances.account_id
      AND au.user_id = auth.uid()
  )
);
