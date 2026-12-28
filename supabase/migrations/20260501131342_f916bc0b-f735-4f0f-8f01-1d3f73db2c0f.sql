-- Helper functions to identify the current agency staff
CREATE OR REPLACE FUNCTION public.current_agency_staff_id()
RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.agency_staff
  WHERE user_id = auth.uid() AND is_active = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_agency_staff_role()
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT role FROM public.agency_staff
  WHERE user_id = auth.uid() AND is_active = true
  LIMIT 1;
$$;

-- Replace overly permissive SELECT policy on agency_tasks
DROP POLICY IF EXISTS "Agency members view tasks" ON public.agency_tasks;

CREATE POLICY "Agency members view tasks"
ON public.agency_tasks
FOR SELECT
TO authenticated
USING (
  public.is_agency_member()
  AND (
    public.has_role(auth.uid(), 'admin'::app_role)
    OR public.current_agency_staff_role() IN ('admin', 'owner')
    OR assigned_to_staff_id = public.current_agency_staff_id()
    OR created_by = auth.uid()
  )
);