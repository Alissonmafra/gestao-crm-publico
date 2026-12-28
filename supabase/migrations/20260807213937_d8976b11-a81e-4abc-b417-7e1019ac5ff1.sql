DROP POLICY IF EXISTS "Account members manage whatsapp instances" ON public.whatsapp_instances;

CREATE POLICY "Account admins manage whatsapp instances"
ON public.whatsapp_instances FOR ALL TO authenticated
USING (public.is_account_admin(account_id))
WITH CHECK (public.is_account_admin(account_id));