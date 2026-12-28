
-- 1. Add phone + opt-in to agency_staff
ALTER TABLE public.agency_staff
  ADD COLUMN IF NOT EXISTS whatsapp_phone text,
  ADD COLUMN IF NOT EXISTS notify_whatsapp boolean NOT NULL DEFAULT true;

-- 2. Extend agency_task_notifications with channel tracking
ALTER TABLE public.agency_task_notifications
  ADD COLUMN IF NOT EXISTS channel text NOT NULL DEFAULT 'app',
  ADD COLUMN IF NOT EXISTS sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS error text;

-- 3. Helper to call notify-task-assignee via pg_net
CREATE OR REPLACE FUNCTION public.dispatch_task_whatsapp_notification(
  p_task_id uuid,
  p_event text,
  p_actor_name text DEFAULT NULL,
  p_excerpt text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_url text := 'https://seuprojetoref.supabase.co/functions/v1/notify-task-assignee';
  v_anon text := 'SUA_CHAVE_ANON_SUPABASE_AQUI';
BEGIN
  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type','application/json','apikey', v_anon, 'Authorization','Bearer '||v_anon),
    body := jsonb_build_object(
      'task_id', p_task_id,
      'event_type', p_event,
      'actor_name', p_actor_name,
      'comment_excerpt', p_excerpt
    )
  );
EXCEPTION WHEN OTHERS THEN
  -- never block the originating transaction
  NULL;
END;
$$;

-- 4. Extend log_task_changes to also dispatch WhatsApp
CREATE OR REPLACE FUNCTION public.log_task_changes()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_actor_name text;
  v_assignee_user uuid;
BEGIN
  SELECT COALESCE(p.full_name, p.email) INTO v_actor_name
  FROM public.profiles p WHERE p.id = v_actor;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, to_value)
    VALUES (NEW.id, v_actor, v_actor_name, 'created', NEW.title);

    IF NEW.assigned_to_staff_id IS NOT NULL THEN
      SELECT user_id INTO v_assignee_user FROM public.agency_staff WHERE id = NEW.assigned_to_staff_id;
      IF v_assignee_user IS NOT NULL AND v_assignee_user <> v_actor THEN
        INSERT INTO public.agency_task_notifications (task_id, recipient_user_id, kind, message)
        VALUES (NEW.id, v_assignee_user, 'assigned', 'Nova tarefa atribuída: ' || NEW.title);
      END IF;

      -- WhatsApp
      PERFORM public.dispatch_task_whatsapp_notification(NEW.id, 'created', v_actor_name, NULL);
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.status IS DISTINCT FROM OLD.status THEN
      INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, from_value, to_value)
      VALUES (NEW.id, v_actor, v_actor_name, 'status_changed', OLD.status::text, NEW.status::text);

      IF NEW.status = 'concluido' AND OLD.status <> 'concluido' THEN
        NEW.completed_at := COALESCE(NEW.completed_at, now());
        NEW.completed_by := COALESCE(NEW.completed_by, v_actor);
        INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, to_value)
        VALUES (NEW.id, v_actor, v_actor_name, 'completed', NEW.title);
      END IF;
    END IF;

    IF NEW.assigned_to_staff_id IS DISTINCT FROM OLD.assigned_to_staff_id THEN
      INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, from_value, to_value)
      VALUES (NEW.id, v_actor, v_actor_name, 'assignee_changed',
              OLD.assigned_to_staff_id::text, NEW.assigned_to_staff_id::text);

      IF NEW.assigned_to_staff_id IS NOT NULL THEN
        SELECT user_id INTO v_assignee_user FROM public.agency_staff WHERE id = NEW.assigned_to_staff_id;
        IF v_assignee_user IS NOT NULL AND v_assignee_user <> v_actor THEN
          INSERT INTO public.agency_task_notifications (task_id, recipient_user_id, kind, message)
          VALUES (NEW.id, v_assignee_user, 'assigned', 'Tarefa atribuída a você: ' || NEW.title);
        END IF;

        PERFORM public.dispatch_task_whatsapp_notification(NEW.id, 'reassigned', v_actor_name, NULL);
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$function$;

-- 5. Extend log_task_comment to also dispatch WhatsApp
CREATE OR REPLACE FUNCTION public.log_task_comment()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_assignee_user uuid;
  v_task_title text;
  v_assignee_staff uuid;
BEGIN
  INSERT INTO public.agency_task_activity_log (task_id, actor_id, actor_name, action, to_value)
  VALUES (NEW.task_id, NEW.author_id, NEW.author_name, 'commented', LEFT(NEW.message, 100));

  SELECT title, assigned_to_staff_id INTO v_task_title, v_assignee_staff
  FROM public.agency_tasks WHERE id = NEW.task_id;

  IF v_assignee_staff IS NOT NULL THEN
    SELECT user_id INTO v_assignee_user FROM public.agency_staff WHERE id = v_assignee_staff;
    IF v_assignee_user IS NOT NULL AND v_assignee_user <> NEW.author_id THEN
      INSERT INTO public.agency_task_notifications (task_id, recipient_user_id, kind, message)
      VALUES (NEW.task_id, v_assignee_user, 'commented',
              COALESCE(NEW.author_name, 'Alguém') || ' comentou em: ' || v_task_title);

      PERFORM public.dispatch_task_whatsapp_notification(
        NEW.task_id, 'commented', NEW.author_name, LEFT(NEW.message, 200)
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$function$;
