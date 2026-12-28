REVOKE ALL ON FUNCTION public.sync_lead_pipeline() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.log_lead_pipeline_move() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.get_staff_permissions(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_staff_permissions(uuid) TO authenticated, service_role;