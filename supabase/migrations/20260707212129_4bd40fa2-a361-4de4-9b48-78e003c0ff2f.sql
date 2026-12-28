
-- 1. Fix mutable search_path on _norm_name
CREATE OR REPLACE FUNCTION public._norm_name(t text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = public
AS $function$
  SELECT lower(translate(coalesce(trim(t),''),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç',
    'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc'))
$function$;

-- 2. Revoke EXECUTE on SECURITY DEFINER functions from anon and, when internal-only, from authenticated too.
-- Trigger-only or server-only functions: revoke from anon and authenticated (service_role/trigger execution unaffected).
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.trigger_notify_new_task() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_pipeline_stages_on_account() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_content_options_on_account() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.ensure_agency_client_account() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_task_comment() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.log_task_changes() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.stop_cadence_on_stage_change() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.email_queue_wake() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.email_queue_dispatch() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_default_pipeline_stages(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.create_default_content_options(uuid) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.dispatch_task_whatsapp_notification(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.generate_series_occurrences(uuid, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM PUBLIC, anon, authenticated;

-- RLS helper / app-called functions: keep authenticated, revoke anon.
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, app_role) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_account_admin(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.user_belongs_to_account(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_user_account_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_user_accounts() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_user_organization_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.is_agency_member() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_agency_staff_id() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.current_agency_staff_role() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_playbooks(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_delete_playbooks(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.user_has_staff_access(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_whatsapp_instance(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.get_staff_permissions(uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.add_checklist_item_to_series(uuid, text) FROM PUBLIC, anon;

-- 3. Restrict whatsapp-media write policies (only service_role writes; app never uploads directly).
DROP POLICY IF EXISTS whatsapp_media_authenticated_upload ON storage.objects;
DROP POLICY IF EXISTS whatsapp_media_authenticated_update ON storage.objects;
DROP POLICY IF EXISTS whatsapp_media_authenticated_delete ON storage.objects;

-- 4. Public bucket listing: drop broad SELECT policies. Public bucket files remain
-- reachable via /object/public/... URLs (RLS is bypassed for public bucket direct reads),
-- but authenticated LIST is now restricted so users cannot enumerate other accounts' files.
DROP POLICY IF EXISTS whatsapp_media_public_read ON storage.objects;
DROP POLICY IF EXISTS "Public can view campaign media" ON storage.objects;

-- 5. Tighten campaign-media write policies: require a valid UUID campaign_id path segment
-- (prevents path-parsing edge cases) and keep existing ownership scoping.
DROP POLICY IF EXISTS "Account members upload campaign media" ON storage.objects;
DROP POLICY IF EXISTS "Account members update campaign media" ON storage.objects;

CREATE POLICY "Account members upload campaign media"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'campaign-media'
  AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND EXISTS (
    SELECT 1
    FROM public.whatsapp_campaigns wc
    WHERE wc.id::text = split_part(objects.name, '/', 1)
      AND (
        public.user_belongs_to_account(wc.account_id)
        OR public.user_has_staff_access(wc.account_id)
      )
  )
);

CREATE POLICY "Account members update campaign media"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
  bucket_id = 'campaign-media'
  AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND EXISTS (
    SELECT 1
    FROM public.whatsapp_campaigns wc
    WHERE wc.id::text = split_part(objects.name, '/', 1)
      AND (
        public.user_belongs_to_account(wc.account_id)
        OR public.user_has_staff_access(wc.account_id)
      )
  )
)
WITH CHECK (
  bucket_id = 'campaign-media'
  AND split_part(name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  AND EXISTS (
    SELECT 1
    FROM public.whatsapp_campaigns wc
    WHERE wc.id::text = split_part(objects.name, '/', 1)
      AND (
        public.user_belongs_to_account(wc.account_id)
        OR public.user_has_staff_access(wc.account_id)
      )
  )
);
