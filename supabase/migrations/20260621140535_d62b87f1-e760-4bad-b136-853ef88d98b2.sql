
-- 1. agent_sessions: enable RLS, lock down
ALTER TABLE public.agent_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins manage agent sessions" ON public.agent_sessions;
CREATE POLICY "Admins manage agent sessions"
  ON public.agent_sessions
  FOR ALL
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

-- 2. google_calendar_connections: restrict to owner user
DROP POLICY IF EXISTS "Users can view their account's calendar connections" ON public.google_calendar_connections;
DROP POLICY IF EXISTS "Users can update their account's calendar connections" ON public.google_calendar_connections;
DROP POLICY IF EXISTS "Users can delete their account's calendar connections" ON public.google_calendar_connections;
DROP POLICY IF EXISTS "Users can insert calendar connections for their account" ON public.google_calendar_connections;

CREATE POLICY "Owner can view own calendar connection"
  ON public.google_calendar_connections FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Owner can insert own calendar connection"
  ON public.google_calendar_connections FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid());

CREATE POLICY "Owner can update own calendar connection"
  ON public.google_calendar_connections FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Owner can delete own calendar connection"
  ON public.google_calendar_connections FOR DELETE
  TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'::app_role));

-- 3. whatsapp_instances: remove the broad ALL policy for all account members
DROP POLICY IF EXISTS "account users manage their whatsapp instances" ON public.whatsapp_instances;

-- Restrict to account owners/admins (regular members lose access to the API token).
CREATE POLICY "Account admins manage whatsapp instances"
  ON public.whatsapp_instances
  FOR ALL
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.account_users au
      WHERE au.account_id = whatsapp_instances.account_id
        AND au.user_id = auth.uid()
        AND au.role IN ('owner','admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.account_users au
      WHERE au.account_id = whatsapp_instances.account_id
        AND au.user_id = auth.uid()
        AND au.role IN ('owner','admin')
    )
  );

-- 4. Content tables: remove broad "true" SELECT policy granting cross-account read
DROP POLICY IF EXISTS "Authenticated users can view channels" ON public.content_channels;
DROP POLICY IF EXISTS "Authenticated users can view formats" ON public.content_formats;
DROP POLICY IF EXISTS "Authenticated users can view types" ON public.content_types;
DROP POLICY IF EXISTS "Authenticated users can view retina categories" ON public.content_retina_categories;

-- 5. whatsapp-media storage bucket: restrict writes to authenticated only
DROP POLICY IF EXISTS "whatsapp_media_service_upload" ON storage.objects;
DROP POLICY IF EXISTS "whatsapp_media_service_update" ON storage.objects;
DROP POLICY IF EXISTS "whatsapp_media_service_delete" ON storage.objects;

CREATE POLICY "whatsapp_media_authenticated_upload"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'whatsapp-media');

CREATE POLICY "whatsapp_media_authenticated_update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (bucket_id = 'whatsapp-media')
  WITH CHECK (bucket_id = 'whatsapp-media');

CREATE POLICY "whatsapp_media_authenticated_delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (bucket_id = 'whatsapp-media');

-- 6. campaign-media bucket: scope INSERT by campaign ownership
DROP POLICY IF EXISTS "Auth users can upload campaign media" ON storage.objects;

CREATE POLICY "Account members upload campaign media"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'campaign-media'
    AND (
      public.has_role(auth.uid(), 'admin'::app_role)
      OR EXISTS (
        SELECT 1 FROM public.whatsapp_campaigns wc
        JOIN public.account_users au ON au.account_id = wc.account_id
        WHERE wc.id::text = split_part(name, '/', 1)
          AND au.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.whatsapp_campaigns wc
        WHERE wc.id::text = split_part(name, '/', 1)
          AND public.user_has_staff_access(wc.account_id)
      )
    )
  );

CREATE POLICY "Account members update campaign media"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'campaign-media'
    AND (
      public.has_role(auth.uid(), 'admin'::app_role)
      OR EXISTS (
        SELECT 1 FROM public.whatsapp_campaigns wc
        JOIN public.account_users au ON au.account_id = wc.account_id
        WHERE wc.id::text = split_part(name, '/', 1)
          AND au.user_id = auth.uid()
      )
      OR EXISTS (
        SELECT 1 FROM public.whatsapp_campaigns wc
        WHERE wc.id::text = split_part(name, '/', 1)
          AND public.user_has_staff_access(wc.account_id)
      )
    )
  );

-- 7. Set fixed search_path on email queue helper functions
ALTER FUNCTION public.enqueue_email(text, jsonb) SET search_path = public, pgmq;
ALTER FUNCTION public.read_email_batch(text, integer, integer) SET search_path = public, pgmq;
ALTER FUNCTION public.delete_email(text, bigint) SET search_path = public, pgmq;
ALTER FUNCTION public.move_to_dlq(text, text, bigint, jsonb) SET search_path = public, pgmq;

-- 8. Revoke execute on SECURITY DEFINER queue helpers from anon
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM anon, PUBLIC;
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM anon, PUBLIC, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM anon, PUBLIC, authenticated;
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM anon, PUBLIC, authenticated;
GRANT EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.delete_email(text, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) TO service_role;
