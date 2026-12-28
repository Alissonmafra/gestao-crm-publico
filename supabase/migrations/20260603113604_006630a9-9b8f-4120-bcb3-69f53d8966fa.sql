
CREATE OR REPLACE FUNCTION public.can_manage_whatsapp_instance(_account_id uuid)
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
        OR COALESCE(p.can_whatsapp, false) = true
      )
  );
$$;

CREATE POLICY "agency staff manage whatsapp instances"
ON public.whatsapp_instances
FOR ALL
TO authenticated
USING (public.can_manage_whatsapp_instance(account_id))
WITH CHECK (public.can_manage_whatsapp_instance(account_id));
