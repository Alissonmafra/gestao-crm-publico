ALTER TABLE public.client_action_plan_items
  ADD COLUMN IF NOT EXISTS assigned_staff_ids uuid[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS client_responsible boolean NOT NULL DEFAULT false;

UPDATE public.client_action_plan_items SET
  assigned_staff_ids = CASE WHEN assigned_to_staff_id IS NOT NULL THEN ARRAY[assigned_to_staff_id] ELSE '{}' END,
  client_responsible = (responsible_type = 'cliente');

CREATE INDEX IF NOT EXISTS idx_agency_tasks_action_plan_item ON public.agency_tasks(action_plan_item_id) WHERE action_plan_item_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.ap_item_log() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n text := public.ap_actor_name();
  fmt_old text; fmt_new text;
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
  IF OLD.assigned_staff_ids IS DISTINCT FROM NEW.assigned_staff_ids OR OLD.client_responsible IS DISTINCT FROM NEW.client_responsible THEN
    SELECT concat_ws(', ', CASE WHEN OLD.client_responsible THEN 'Cliente' END, string_agg(s.name, ', ')) INTO fmt_old
      FROM public.agency_staff s WHERE s.id = ANY(OLD.assigned_staff_ids);
    SELECT concat_ws(', ', CASE WHEN NEW.client_responsible THEN 'Cliente' END, string_agg(s.name, ', ')) INTO fmt_new
      FROM public.agency_staff s WHERE s.id = ANY(NEW.assigned_staff_ids);
    INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,old_value,new_value)
    VALUES (NEW.action_plan_id,NEW.id,NEW.account_id,auth.uid(),n,'responsavel',NULLIF(fmt_old,''),NULLIF(fmt_new,''));
  END IF;
  IF OLD.due_date IS DISTINCT FROM NEW.due_date THEN
    INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,old_value,new_value)
    VALUES (NEW.action_plan_id,NEW.id,NEW.account_id,auth.uid(),n,'prazo',OLD.due_date::text,NEW.due_date::text);
  END IF;
  IF OLD.title IS DISTINCT FROM NEW.title OR OLD.description IS DISTINCT FROM NEW.description OR OLD.priority IS DISTINCT FROM NEW.priority OR OLD.observations IS DISTINCT FROM NEW.observations THEN
    INSERT INTO public.client_action_plan_activity(action_plan_id,item_id,account_id,user_id,user_name,action,new_value)
    VALUES (NEW.action_plan_id,NEW.id,NEW.account_id,auth.uid(),n,'editada',NEW.title);
  END IF;
  IF OLD.status IS DISTINCT FROM NEW.status THEN
    UPDATE public.agency_tasks SET
      status = CASE WHEN NEW.status='concluido' THEN 'concluido'::task_status
                    WHEN NEW.status='em_andamento' THEN 'em_andamento'::task_status
                    WHEN NEW.status='aguardando_cliente' THEN 'aguardando_cliente'::task_status
                    WHEN NEW.status='em_revisao' THEN 'em_revisao'::task_status
                    ELSE 'a_fazer'::task_status END,
      completed_at = CASE WHEN NEW.status='concluido' THEN COALESCE(completed_at, now()) ELSE NULL END
    WHERE (action_plan_item_id = NEW.id OR id = NEW.linked_agency_task_id)
      AND (status = 'concluido') IS DISTINCT FROM (NEW.status = 'concluido');
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.ap_task_to_item() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.action_plan_item_id IS NULL OR OLD.status IS NOT DISTINCT FROM NEW.status THEN RETURN NEW; END IF;
  IF NEW.status = 'concluido' THEN
    IF NOT EXISTS (SELECT 1 FROM public.agency_tasks WHERE action_plan_item_id = NEW.action_plan_item_id AND status <> 'concluido') THEN
      UPDATE public.client_action_plan_items SET status='concluido' WHERE id = NEW.action_plan_item_id AND status <> 'concluido';
    END IF;
  ELSE
    UPDATE public.client_action_plan_items SET status = CASE
        WHEN NEW.status='em_andamento' THEN 'em_andamento'
        WHEN NEW.status='aguardando_cliente' THEN 'aguardando_cliente'
        WHEN NEW.status='em_revisao' THEN 'em_revisao'
        ELSE 'pendente' END
    WHERE id = NEW.action_plan_item_id AND status = 'concluido';
  END IF;
  RETURN NEW;
END $$;