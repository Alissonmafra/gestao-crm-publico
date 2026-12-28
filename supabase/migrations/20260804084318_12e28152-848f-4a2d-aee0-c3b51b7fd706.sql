CREATE OR REPLACE FUNCTION public.get_lead_interaction_counts(p_account_id uuid)
RETURNS TABLE(lead_id uuid, total bigint)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT li.lead_id, count(*)::bigint
  FROM public.lead_interactions li
  WHERE li.account_id = p_account_id
    AND (
      public.user_belongs_to_account(p_account_id)
      OR public.user_has_staff_access(p_account_id)
      OR public.has_role(auth.uid(), 'admin'::app_role)
    )
  GROUP BY li.lead_id
$$;

REVOKE ALL ON FUNCTION public.get_lead_interaction_counts(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_lead_interaction_counts(uuid) TO authenticated;