CREATE OR REPLACE FUNCTION public.can_manage_campaigns(_account_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.agency_staff s
    LEFT JOIN public.staff_client_permissions p
      ON p.staff_id = s.id AND p.account_id = _account_id
    WHERE s.user_id = auth.uid()
      AND s.is_active = true
      AND (
        s.role IN ('owner','admin')
        OR COALESCE(p.can_campaigns, false) = true
      )
  );
$$;

REVOKE EXECUTE ON FUNCTION public.can_manage_campaigns(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_manage_campaigns(uuid) TO authenticated, service_role;

CREATE POLICY "Agency staff manage campaigns"
ON public.whatsapp_campaigns
FOR ALL
TO authenticated
USING (public.can_manage_campaigns(account_id))
WITH CHECK (public.can_manage_campaigns(account_id));

CREATE POLICY "Agency staff manage campaign recipients"
ON public.whatsapp_campaign_recipients
FOR ALL
TO authenticated
USING (EXISTS (
  SELECT 1 FROM public.whatsapp_campaigns c
  WHERE c.id = whatsapp_campaign_recipients.campaign_id
    AND public.can_manage_campaigns(c.account_id)
))
WITH CHECK (EXISTS (
  SELECT 1 FROM public.whatsapp_campaigns c
  WHERE c.id = whatsapp_campaign_recipients.campaign_id
    AND public.can_manage_campaigns(c.account_id)
));