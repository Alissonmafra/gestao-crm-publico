-- Permissões por funcionário para criar/editar/excluir cards na Gestão de Tarefas.
-- Default true preserva o comportamento atual (qualquer membro da agência podia
-- fazer tudo) até o admin desligar explicitamente para algum colaborador.
ALTER TABLE public.agency_staff
  ADD COLUMN IF NOT EXISTS can_create_tasks boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_edit_tasks boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS can_delete_tasks boolean NOT NULL DEFAULT true;

DROP POLICY IF EXISTS "Agency members create tasks" ON public.agency_tasks;
CREATE POLICY "Agency members create tasks"
  ON public.agency_tasks
  FOR INSERT
  WITH CHECK (
    is_agency_member()
    AND (
      has_role(auth.uid(), 'admin'::app_role)
      OR current_agency_staff_role() = ANY (ARRAY['admin'::text, 'owner'::text])
      OR COALESCE(
        (SELECT can_create_tasks FROM public.agency_staff WHERE user_id = auth.uid() AND is_active LIMIT 1),
        true
      )
    )
  );

DROP POLICY IF EXISTS "Agency members update tasks" ON public.agency_tasks;
CREATE POLICY "Agency members update tasks"
  ON public.agency_tasks
  FOR UPDATE
  USING (
    is_agency_member()
    AND (
      has_role(auth.uid(), 'admin'::app_role)
      OR current_agency_staff_role() = ANY (ARRAY['admin'::text, 'owner'::text])
      OR COALESCE(
        (SELECT can_edit_tasks FROM public.agency_staff WHERE user_id = auth.uid() AND is_active LIMIT 1),
        true
      )
    )
  );

DROP POLICY IF EXISTS "Admins or creator delete tasks" ON public.agency_tasks;
CREATE POLICY "Admins or creator delete tasks"
  ON public.agency_tasks
  FOR DELETE
  USING (
    has_role(auth.uid(), 'admin'::app_role)
    OR current_agency_staff_role() = ANY (ARRAY['admin'::text, 'owner'::text])
    OR (
      created_by = auth.uid()
      AND COALESCE(
        (SELECT can_delete_tasks FROM public.agency_staff WHERE user_id = auth.uid() AND is_active LIMIT 1),
        true
      )
    )
  );
