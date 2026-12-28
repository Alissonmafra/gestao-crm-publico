DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['accounts','content_channels','content_formats','content_types','content_retina_categories','reference_library','strategy_documents'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS "Donos e admins da agência acessam todos os clientes" ON public.%I', t);
    EXECUTE format('CREATE POLICY "Donos e admins da agência acessam todos os clientes" ON public.%I FOR ALL TO authenticated USING (public.current_agency_staff_role() IN (''owner'',''admin'')) WITH CHECK (public.current_agency_staff_role() IN (''owner'',''admin''))', t);
  END LOOP;
END $$;
DROP POLICY IF EXISTS "Donos e admins da agência gerenciam comentários" ON public.social_post_comments;
CREATE POLICY "Donos e admins da agência gerenciam comentários" ON public.social_post_comments FOR ALL TO authenticated
USING (public.current_agency_staff_role() IN ('owner','admin'))
WITH CHECK (public.current_agency_staff_role() IN ('owner','admin') AND author_id = auth.uid());