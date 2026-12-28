CREATE POLICY "Account members manage own whatsapp instances"
ON public.whatsapp_instances
FOR ALL
TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR account_id IN (SELECT public.get_user_accounts())
)
WITH CHECK (
  public.user_belongs_to_account(account_id)
  OR account_id IN (SELECT public.get_user_accounts())
);

REVOKE SELECT (evolution_api_token), UPDATE (evolution_api_token), INSERT (evolution_api_token)
  ON public.whatsapp_instances FROM authenticated, anon;

GRANT ALL ON public.whatsapp_instances TO service_role;