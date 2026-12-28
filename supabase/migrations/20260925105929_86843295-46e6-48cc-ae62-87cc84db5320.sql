ALTER TABLE public.agency_tasks ADD COLUMN IF NOT EXISTS social_post_id uuid REFERENCES public.social_posts(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS agency_tasks_social_post_uidx ON public.agency_tasks(social_post_id) WHERE social_post_id IS NOT NULL;
ALTER TABLE public.video_edit_logs ADD COLUMN IF NOT EXISTS task_id uuid REFERENCES public.agency_tasks(id) ON DELETE CASCADE;
CREATE UNIQUE INDEX IF NOT EXISTS video_edit_logs_task_uidx ON public.video_edit_logs(task_id) WHERE task_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_reels_edit_task()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_vm uuid; v_task record;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM agency_tasks WHERE social_post_id = OLD.id AND status <> 'concluido';
    RETURN OLD;
  END IF;

  SELECT * INTO v_task FROM agency_tasks WHERE social_post_id = NEW.id LIMIT 1;

  IF NEW.format IS DISTINCT FROM 'Reels' THEN
    IF v_task.id IS NOT NULL AND v_task.status <> 'concluido' THEN
      DELETE FROM agency_tasks WHERE id = v_task.id;
    END IF;
    RETURN NEW;
  END IF;

  IF v_task.id IS NULL THEN
    SELECT vm_responsible_id INTO v_vm FROM agency_clients
     WHERE account_id = NEW.account_id AND status <> 'cancelado'
     ORDER BY (vm_responsible_id IS NULL), created_at DESC LIMIT 1;
    INSERT INTO agency_tasks (title, account_id, assigned_to_staff_id, area, priority, status, start_date, due_date, recurrence, created_by, social_post_id)
    VALUES ('Editar vídeo: ' || NEW.title, NEW.account_id, v_vm, 'video_maker', 'media', 'a_fazer',
            (now() AT TIME ZONE 'America/Sao_Paulo')::date, NEW.publish_date, 'unica', COALESCE(auth.uid(), NEW.created_by), NEW.id);
  ELSIF v_task.status <> 'concluido' AND (v_task.due_date IS DISTINCT FROM NEW.publish_date OR v_task.title IS DISTINCT FROM 'Editar vídeo: ' || NEW.title) THEN
    UPDATE agency_tasks SET due_date = NEW.publish_date, title = 'Editar vídeo: ' || NEW.title WHERE id = v_task.id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_reels_edit_task ON public.social_posts;
CREATE TRIGGER trg_sync_reels_edit_task AFTER INSERT OR UPDATE OF format, title, publish_date OR DELETE ON public.social_posts
FOR EACH ROW EXECUTE FUNCTION public.sync_reels_edit_task();

CREATE OR REPLACE FUNCTION public.sync_edit_log_from_task()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.social_post_id IS NULL OR NEW.account_id IS NULL THEN RETURN NEW; END IF;
  IF NEW.status = 'concluido' AND OLD.status IS DISTINCT FROM 'concluido' THEN
    INSERT INTO video_edit_logs (account_id, data, quantidade, observacoes, created_by, task_id)
    VALUES (NEW.account_id, (COALESCE(NEW.completed_at, now()) AT TIME ZONE 'America/Sao_Paulo')::date, 1,
            'Automático: ' || NEW.title, COALESCE(NEW.completed_by, auth.uid(), NEW.created_by), NEW.id)
    ON CONFLICT (task_id) WHERE task_id IS NOT NULL DO NOTHING;
  ELSIF OLD.status = 'concluido' AND NEW.status <> 'concluido' THEN
    DELETE FROM video_edit_logs WHERE task_id = NEW.id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_edit_log_from_task ON public.agency_tasks;
CREATE TRIGGER trg_sync_edit_log_from_task AFTER UPDATE OF status ON public.agency_tasks
FOR EACH ROW EXECUTE FUNCTION public.sync_edit_log_from_task();