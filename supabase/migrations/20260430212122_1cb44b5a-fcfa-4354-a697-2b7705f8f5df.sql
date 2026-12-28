
REVOKE EXECUTE ON FUNCTION public.generate_series_occurrences(uuid, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.generate_series_occurrences(uuid, integer) TO authenticated, service_role;
