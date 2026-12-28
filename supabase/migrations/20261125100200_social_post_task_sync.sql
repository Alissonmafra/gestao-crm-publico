-- Generaliza o trigger que cria/atualiza/remove uma agency_task a partir de um
-- social_posts (antes só pra format='Reels') pra cobrir todo tipo de conteúdo, e
-- adiciona a sincronização de conclusão nos dois sentidos com o status do post.
--
-- Tipo (confirmado contra os dados reais de social_posts nesta sessão — format é o
-- campo confiável, form fica vazio em ~16% das linhas):
--   vídeo      se format='Reels' OU form='Vídeo'
--   carrossel  se format='Carrossel' OU form ILIKE 'Carrossel%'
--   estático   nos demais casos
-- vídeo -> área video_maker / papel 'vm' (vm_responsible_id); carrossel/estático -> área
-- social_media / papel 'sm' (sm_responsible_id).

CREATE OR REPLACE FUNCTION public.classify_social_post_type(p_format text, p_form text)
RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_format = 'Reels' OR p_form = 'Vídeo' THEN 'video'
    WHEN p_format = 'Carrossel' OR p_form ILIKE 'Carrossel%' THEN 'carrossel'
    ELSE 'estatico'
  END;
$$;

CREATE OR REPLACE FUNCTION public.sync_social_post_task()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_task record;
  v_tipo text;
  v_area task_area;
  v_role text;
  v_assigned uuid;
  v_title text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM agency_tasks WHERE social_post_id = OLD.id AND status <> 'concluido';
    RETURN OLD;
  END IF;

  SELECT * INTO v_task FROM agency_tasks WHERE social_post_id = NEW.id LIMIT 1;

  -- Conclusão sincronizada com o status do post (substitui a conclusão manual na UI,
  -- que fica travada pra tarefas com social_post_id — ver TaskDetailDrawer/List/Kanban).
  IF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status AND v_task.id IS NOT NULL THEN
    IF NEW.status = 'publicado' AND v_task.status <> 'concluido' THEN
      UPDATE agency_tasks SET status = 'concluido', completed_at = now(), completed_by = COALESCE(auth.uid(), NEW.created_by)
       WHERE id = v_task.id;
    ELSIF OLD.status = 'publicado' AND NEW.status <> 'publicado' AND v_task.status = 'concluido' THEN
      UPDATE agency_tasks SET status = 'a_fazer', completed_at = NULL, completed_by = NULL
       WHERE id = v_task.id;
    END IF;
    SELECT * INTO v_task FROM agency_tasks WHERE social_post_id = NEW.id LIMIT 1;
  END IF;

  v_tipo := classify_social_post_type(NEW.format, NEW.form);
  IF v_tipo = 'video' THEN
    v_area := 'video_maker'; v_role := 'vm'; v_title := 'Vídeo: ' || NEW.title;
  ELSIF v_tipo = 'carrossel' THEN
    v_area := 'social_media'; v_role := 'sm'; v_title := 'Carrossel: ' || NEW.title;
  ELSE
    v_area := 'social_media'; v_role := 'sm'; v_title := 'Arte: ' || NEW.title;
  END IF;

  SELECT CASE v_role WHEN 'vm' THEN vm_responsible_id ELSE sm_responsible_id END
    INTO v_assigned
    FROM agency_clients
   WHERE account_id = NEW.account_id AND status <> 'cancelado'
   ORDER BY (CASE v_role WHEN 'vm' THEN vm_responsible_id ELSE sm_responsible_id END IS NULL), created_at DESC
   LIMIT 1;

  IF v_task.id IS NULL THEN
    INSERT INTO agency_tasks (title, account_id, assigned_to_staff_id, responsible_role, area, priority, status, start_date, due_date, recurrence, created_by, social_post_id)
    VALUES (v_title, NEW.account_id, v_assigned, v_role, v_area, 'media', 'a_fazer',
            (now() AT TIME ZONE 'America/Sao_Paulo')::date, NEW.publish_date, 'unica', COALESCE(auth.uid(), NEW.created_by), NEW.id);
  ELSIF v_task.status <> 'concluido' AND (
    v_task.due_date IS DISTINCT FROM NEW.publish_date
    OR v_task.title IS DISTINCT FROM v_title
    OR v_task.area IS DISTINCT FROM v_area
    OR v_task.responsible_role IS DISTINCT FROM v_role
  ) THEN
    UPDATE agency_tasks
       SET due_date = NEW.publish_date, title = v_title, area = v_area,
           responsible_role = v_role, assigned_to_staff_id = v_assigned
     WHERE id = v_task.id;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_reels_edit_task ON public.social_posts;
DROP TRIGGER IF EXISTS trg_sync_social_post_task ON public.social_posts;
CREATE TRIGGER trg_sync_social_post_task
  AFTER INSERT OR UPDATE OF format, form, title, publish_date, status OR DELETE ON public.social_posts
  FOR EACH ROW EXECUTE FUNCTION public.sync_social_post_task();

-- video_edit_logs só deve ser logado quando a tarefa concluída é mesmo de edição de
-- vídeo (area='video_maker') — antes só existiam tarefas de Reels ligadas a post, agora
-- carrossel/estático também ganham social_post_id, então sem esse filtro passaria a logar
-- "edição de vídeo" pra uma arte/carrossel concluído.
CREATE OR REPLACE FUNCTION public.sync_edit_log_from_task()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.social_post_id IS NULL OR NEW.account_id IS NULL OR NEW.area <> 'video_maker' THEN RETURN NEW; END IF;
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
