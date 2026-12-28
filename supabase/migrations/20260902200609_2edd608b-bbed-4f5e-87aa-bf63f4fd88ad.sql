CREATE POLICY "Agency members podem ver agency_staff"
ON public.agency_staff
FOR SELECT
TO authenticated
USING (public.is_agency_member());