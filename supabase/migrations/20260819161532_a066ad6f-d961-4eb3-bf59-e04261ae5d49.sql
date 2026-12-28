CREATE POLICY "Account members can view own whatsapp instances"
ON public.whatsapp_instances
FOR SELECT
TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR EXISTS (
    SELECT 1 FROM public.account_users au
    WHERE au.user_id = auth.uid() AND au.account_id = whatsapp_instances.account_id
  )
);

REVOKE SELECT (evolution_api_token), UPDATE (evolution_api_token), INSERT (evolution_api_token)
ON public.whatsapp_instances FROM authenticated;
REVOKE SELECT (evolution_api_token), UPDATE (evolution_api_token), INSERT (evolution_api_token)
ON public.whatsapp_instances FROM anon;
GRANT ALL ON public.whatsapp_instances TO service_role;