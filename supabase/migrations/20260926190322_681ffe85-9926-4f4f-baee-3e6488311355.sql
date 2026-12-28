
CREATE OR REPLACE FUNCTION public.ap_can_edit(_account_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(),'admin'::app_role) OR public.user_has_staff_access(_account_id)
$$;
CREATE OR REPLACE FUNCTION public.ap_can_view(_account_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.ap_can_edit(_account_id) OR public.user_belongs_to_account(_account_id)
$$;

CREATE TABLE public.client_action_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  status text NOT NULL DEFAULT 'ativo',
  start_date date,
  target_date date,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.client_action_plan_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_plan_id uuid NOT NULL REFERENCES public.client_action_plans(id) ON DELETE CASCADE,
  account_id uuid NOT NULL,
  name text NOT NULL,
  description text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.client_action_plan_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_plan_id uuid NOT NULL REFERENCES public.client_action_plans(id) ON DELETE CASCADE,
  section_id uuid REFERENCES public.client_action_plan_sections(id) ON DELETE SET NULL,
  account_id uuid NOT NULL,
  title text NOT NULL,
  description text,
  observations text,
  status text NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente','em_andamento','aguardando_cliente','em_revisao','concluido','cancelado')),
  priority text NOT NULL DEFAULT 'media' CHECK (priority IN ('baixa','media','alta','urgente')),
  assigned_to_staff_id uuid REFERENCES public.agency_staff(id) ON DELETE SET NULL,
  responsible_type text NOT NULL DEFAULT 'staff' CHECK (responsible_type IN ('staff','cliente')),
  start_date date,
  due_date date,
  completed_at timestamptz,
  completed_by uuid,
  completed_by_name text,
  position integer NOT NULL DEFAULT 0,
  auto_complete_on_checklist boolean NOT NULL DEFAULT false,
  linked_agency_task_id uuid REFERENCES public.agency_tasks(id) ON DELETE SET NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.client_action_plan_items(action_plan_id);
CREATE INDEX ON public.client_action_plan_items(linked_agency_task_id);
CREATE TABLE public.client_action_plan_checklist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.client_action_plan_items(id) ON DELETE CASCADE,
  account_id uuid NOT NULL,
  title text NOT NULL,
  completed boolean NOT NULL DEFAULT false,
  completed_at timestamptz,
  completed_by uuid,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.client_action_plan_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.client_action_plan_items(id) ON DELETE CASCADE,
  account_id uuid NOT NULL,
  type text NOT NULL DEFAULT 'link' CHECK (type IN ('file','link')),
  name text NOT NULL,
  url text,
  storage_path text,
  mime_type text,
  created_by uuid,
  created_by_name text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.client_action_plan_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.client_action_plan_items(id) ON DELETE CASCADE,
  account_id uuid NOT NULL,
  user_id uuid,
  user_name text,
  content text NOT NULL,
  is_internal boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.client_action_plan_activity (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_plan_id uuid NOT NULL REFERENCES public.client_action_plans(id) ON DELETE CASCADE,
  item_id uuid,
  account_id uuid NOT NULL,
  user_id uuid,
  user_name text,
  action text NOT NULL,
  old_value text,
  new_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON public.client_action_plan_activity(item_id);
CREATE TABLE public.client_action_plan_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  action_plan_id uuid NOT NULL UNIQUE REFERENCES public.client_action_plans(id) ON DELETE CASCADE,
  account_id uuid NOT NULL,
  token text NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true,
  expires_at timestamptz,
  permissions jsonb NOT NULL DEFAULT '{"progress":true,"tasks":true,"responsibles":true,"deadlines":true,"attachments":true,"comments":false,"client_can_check":false}'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.action_plan_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.action_plan_template_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.action_plan_templates(id) ON DELETE CASCADE,
  name text NOT NULL,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.action_plan_template_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.action_plan_templates(id) ON DELETE CASCADE,
  section_id uuid REFERENCES public.action_plan_template_sections(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text,
  priority text NOT NULL DEFAULT 'media',
  responsible_role text,
  due_offset_days integer NOT NULL DEFAULT 0,
  checklist jsonb NOT NULL DEFAULT '[]'::jsonb,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.agency_tasks ADD COLUMN IF NOT EXISTS action_plan_item_id uuid REFERENCES public.client_action_plan_items(id) ON DELETE SET NULL;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.client_action_plans, public.client_action_plan_sections, public.client_action_plan_items, public.client_action_plan_checklist, public.client_action_plan_attachments, public.client_action_plan_comments, public.client_action_plan_shares, public.action_plan_templates, public.action_plan_template_sections, public.action_plan_template_items TO authenticated;
GRANT SELECT, INSERT ON public.client_action_plan_activity TO authenticated;
GRANT ALL ON public.client_action_plans, public.client_action_plan_sections, public.client_action_plan_items, public.client_action_plan_checklist, public.client_action_plan_attachments, public.client_action_plan_comments, public.client_action_plan_activity, public.client_action_plan_shares, public.action_plan_templates, public.action_plan_template_sections, public.action_plan_template_items TO service_role;

ALTER TABLE public.client_action_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_action_plan_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_action_plan_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_action_plan_checklist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_action_plan_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_action_plan_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_action_plan_activity ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_action_plan_shares ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_plan_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_plan_template_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_plan_template_items ENABLE ROW LEVEL SECURITY;

DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['client_action_plans','client_action_plan_sections','client_action_plan_items','client_action_plan_checklist','client_action_plan_attachments'] LOOP
    EXECUTE format('CREATE POLICY "ap view" ON public.%I FOR SELECT TO authenticated USING (public.ap_can_view(account_id))', t);
    EXECUTE format('CREATE POLICY "ap edit" ON public.%I FOR ALL TO authenticated USING (public.ap_can_edit(account_id)) WITH CHECK (public.ap_can_edit(account_id))', t);
  END LOOP;
END $$;
CREATE POLICY "ap comments view" ON public.client_action_plan_comments FOR SELECT TO authenticated
  USING (public.ap_can_edit(account_id) OR (is_internal = false AND public.user_belongs_to_account(account_id)));
CREATE POLICY "ap comments edit" ON public.client_action_plan_comments FOR ALL TO authenticated
  USING (public.ap_can_edit(account_id)) WITH CHECK (public.ap_can_edit(account_id));
CREATE POLICY "ap activity view" ON public.client_action_plan_activity FOR SELECT TO authenticated USING (public.ap_can_edit(account_id));
CREATE POLICY "ap activity insert" ON public.client_action_plan_activity FOR INSERT TO authenticated WITH CHECK (public.ap_can_edit(account_id));
CREATE POLICY "ap shares" ON public.client_action_plan_shares FOR ALL TO authenticated
  USING (public.ap_can_edit(account_id)) WITH CHECK (public.ap_can_edit(account_id));
CREATE POLICY "ap templates" ON public.action_plan_templates FOR ALL TO authenticated USING (public.is_agency_member()) WITH CHECK (public.is_agency_member());
CREATE POLICY "ap template sections" ON public.action_plan_template_sections FOR ALL TO authenticated USING (public.is_agency_member()) WITH CHECK (public.is_agency_member());
CREATE POLICY "ap template items" ON public.action_plan_template_items FOR ALL TO authenticated USING (public.is_agency_member()) WITH CHECK (public.is_agency_member());

-- account_id always comes from the parent
CREATE OR REPLACE FUNCTION public.ap_set_account_from_plan() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT account_id INTO NEW.account_id FROM public.client_action_plans WHERE id = NEW.action_plan_id;
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.ap_set_account_from_item() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  SELECT account_id INTO NEW.account_id FROM public.client_action_plan_items WHERE id = NEW.item_id;
  RETURN NEW;
END $$;
CREATE TRIGGER ap_sections_acc BEFORE INSERT OR UPDATE ON public.client_action_plan_sections FOR EACH ROW EXECUTE FUNCTION public.ap_set_account_from_plan();
CREATE TRIGGER ap_items_acc BEFORE INSERT OR UPDATE OF action_plan_id ON public.client_action_plan_items FOR EACH ROW EXECUTE FUNCTION public.ap_set_account_from_plan();
CREATE TRIGGER ap_shares_acc BEFORE INSERT OR UPDATE ON public.client_action_plan_shares FOR EACH ROW EXECUTE FUNCTION public.ap_set_account_from_plan();
CREATE TRIGGER ap_check_acc BEFORE INSERT OR UPDATE ON public.client_action_plan_checklist FOR EACH ROW EXECUTE FUNCTION public.ap_set_account_from_item();
CREATE TRIGGER ap_att_acc BEFORE INSERT OR UPDATE ON public.client_action_plan_attachments FOR EACH ROW EXECUTE FUNCTION public.ap_set_account_from_item();
CREATE TRIGGER ap_com_acc BEFORE INSERT OR UPDATE ON public.client_action_plan_comments FOR EACH ROW EXECUTE FUNCTION public.ap_set_account_from_item();

CREATE TRIGGER ap_plans_upd BEFORE UPDATE ON public.client_action_plans FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER ap_items_upd BEFORE UPDATE ON public.client_action_plan_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER ap_shares_upd BEFORE UPDATE ON public.client_action_plan_shares FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER ap_tpl_upd BEFORE UPDATE ON public.action_plan_templates FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- actor name helper
CREATE OR REPLACE FUNCTION public.ap_actor_name() RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((SELECT name FROM public.agency_staff WHERE user_id = auth.uid() LIMIT 1),
                  (SELECT full_name FROM public.profiles WHERE id = auth.uid()), 'Sistema')
$$;

-- item history + completion stamps
CREATE OR REPLACE FUNCTION public.ap_item_before() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.status = 'concluido' AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'concluido') THEN
    NEW.completed_at := COALESCE(NEW.completed_at, now());
    NEW.completed_by := COALESCE(NEW.completed_by, auth.uid());
    NEW.completed_by_name := COALESCE(NEW.completed_by_name, public.ap_actor_name());
  ELSIF NEW.status <> 'concluido' THEN
    NEW.completed_at := NULL; NEW.completed_by := NULL; NEW.completed_by_name := NULL;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ap_item_before BEFORE INSERT OR UPDATE ON public.client_action_plan_items FOR EACH ROW EXECUTE FUNCTION public.ap_item_before();

CREATE OR REPLACE FUNCTION public.ap_item_log() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n text := public.ap_actor_name();
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,new_value)
    VALUES (NEW.action_plan_id,NEW.id,NEW.account_id,auth.uid(),n,'criada',NEW.title);
    RETURN NEW;
  END IF;
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,old_value,new_value)
    VALUES (NEW.action_plan_id,NEW.id,NEW.account_id,auth.uid(),n,
      CASE WHEN NEW.status='concluido' THEN 'concluida' WHEN OLD.status='concluido' THEN 'reaberta' ELSE 'status' END, OLD.status, NEW.status);
  END IF;
  IF OLD.assigned_to_staff_id IS DISTINCT FROM NEW.assigned_to_staff_id OR OLD.responsible_type IS DISTINCT FROM NEW.responsible_type THEN
    INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,old_value,new_value)
    VALUES (NEW.action_plan_id,NEW.id,NEW.account_id,auth.uid(),n,'responsavel',
      CASE WHEN OLD.responsible_type='cliente' THEN 'Cliente' ELSE (SELECT name FROM public.agency_staff WHERE id=OLD.assigned_to_staff_id) END,
      CASE WHEN NEW.responsible_type='cliente' THEN 'Cliente' ELSE (SELECT name FROM public.agency_staff WHERE id=NEW.assigned_to_staff_id) END);
  END IF;
  IF OLD.due_date IS DISTINCT FROM NEW.due_date THEN
    INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,old_value,new_value)
    VALUES (NEW.action_plan_id,NEW.id,NEW.account_id,auth.uid(),n,'prazo',OLD.due_date::text,NEW.due_date::text);
  END IF;
  IF OLD.title IS DISTINCT FROM NEW.title OR OLD.description IS DISTINCT FROM NEW.description OR OLD.priority IS DISTINCT FROM NEW.priority OR OLD.observations IS DISTINCT FROM NEW.observations THEN
    INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,new_value)
    VALUES (NEW.action_plan_id,NEW.id,NEW.account_id,auth.uid(),n,'editada',NEW.title);
  END IF;
  -- sync linked task
  IF NEW.linked_agency_task_id IS NOT NULL AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.agency_tasks SET
      status = CASE WHEN NEW.status='concluido' THEN 'concluido'::task_status
                    WHEN NEW.status='em_andamento' THEN 'em_andamento'::task_status
                    WHEN NEW.status='aguardando_cliente' THEN 'aguardando_cliente'::task_status
                    WHEN NEW.status='em_revisao' THEN 'em_revisao'::task_status
                    ELSE 'a_fazer'::task_status END,
      completed_at = CASE WHEN NEW.status='concluido' THEN COALESCE(completed_at, now()) ELSE NULL END
    WHERE id = NEW.linked_agency_task_id
      AND (status = 'concluido') IS DISTINCT FROM (NEW.status = 'concluido');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ap_item_log AFTER INSERT OR UPDATE ON public.client_action_plan_items FOR EACH ROW EXECUTE FUNCTION public.ap_item_log();

CREATE OR REPLACE FUNCTION public.ap_task_to_item() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.action_plan_item_id IS NOT NULL AND OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.client_action_plan_items SET status = CASE
        WHEN NEW.status='concluido' THEN 'concluido'
        WHEN NEW.status='em_andamento' THEN 'em_andamento'
        WHEN NEW.status='aguardando_cliente' THEN 'aguardando_cliente'
        WHEN NEW.status='em_revisao' THEN 'em_revisao'
        ELSE 'pendente' END
    WHERE id = NEW.action_plan_item_id
      AND (status = 'concluido') IS DISTINCT FROM (NEW.status = 'concluido');
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER ap_task_to_item AFTER UPDATE OF status ON public.agency_tasks FOR EACH ROW EXECUTE FUNCTION public.ap_task_to_item();

CREATE OR REPLACE FUNCTION public.ap_child_log() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid;
BEGIN
  SELECT action_plan_id INTO pid FROM public.client_action_plan_items WHERE id = NEW.item_id;
  INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,new_value)
  VALUES (pid, NEW.item_id, NEW.account_id, auth.uid(), public.ap_actor_name(),
    CASE WHEN TG_TABLE_NAME='client_action_plan_comments' THEN 'comentario'
         WHEN NEW.type='file' THEN 'arquivo' ELSE 'link' END,
    CASE WHEN TG_TABLE_NAME='client_action_plan_comments' THEN left(NEW.content,200) ELSE NEW.name END);
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.ap_comment_log() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid;
BEGIN
  SELECT action_plan_id INTO pid FROM public.client_action_plan_items WHERE id = NEW.item_id;
  INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,new_value)
  VALUES (pid, NEW.item_id, NEW.account_id, auth.uid(), public.ap_actor_name(), 'comentario', left(NEW.content,200));
  RETURN NEW;
END $$;
CREATE OR REPLACE FUNCTION public.ap_attachment_log() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE pid uuid;
BEGIN
  SELECT action_plan_id INTO pid FROM public.client_action_plan_items WHERE id = NEW.item_id;
  INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,new_value)
  VALUES (pid, NEW.item_id, NEW.account_id, auth.uid(), public.ap_actor_name(), CASE WHEN NEW.type='file' THEN 'arquivo' ELSE 'link' END, NEW.name);
  RETURN NEW;
END $$;
DROP FUNCTION public.ap_child_log();
CREATE TRIGGER ap_comment_log AFTER INSERT ON public.client_action_plan_comments FOR EACH ROW EXECUTE FUNCTION public.ap_comment_log();
CREATE TRIGGER ap_attachment_log AFTER INSERT ON public.client_action_plan_attachments FOR EACH ROW EXECUTE FUNCTION public.ap_attachment_log();

-- checklist auto-complete
CREATE OR REPLACE FUNCTION public.ap_checklist_autocomplete() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE iid uuid := COALESCE(NEW.item_id, OLD.item_id);
BEGIN
  IF EXISTS (SELECT 1 FROM public.client_action_plan_items WHERE id=iid AND auto_complete_on_checklist AND status <> 'concluido')
     AND EXISTS (SELECT 1 FROM public.client_action_plan_checklist WHERE item_id=iid)
     AND NOT EXISTS (SELECT 1 FROM public.client_action_plan_checklist WHERE item_id=iid AND NOT completed) THEN
    UPDATE public.client_action_plan_items SET status='concluido' WHERE id=iid;
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER ap_checklist_auto AFTER INSERT OR UPDATE ON public.client_action_plan_checklist FOR EACH ROW EXECUTE FUNCTION public.ap_checklist_autocomplete();

-- storage policies (bucket created separately), path: <account_id>/...
CREATE POLICY "ap files view" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='action-plan-attachments' AND public.ap_can_view(((storage.foldername(name))[1])::uuid));
CREATE POLICY "ap files insert" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id='action-plan-attachments' AND public.ap_can_edit(((storage.foldername(name))[1])::uuid));
CREATE POLICY "ap files delete" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id='action-plan-attachments' AND public.ap_can_edit(((storage.foldername(name))[1])::uuid));
