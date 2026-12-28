CREATE OR REPLACE FUNCTION public.dispatch_task_whatsapp_notification(p_task_id uuid, p_event text DEFAULT 'created', p_actor_name text DEFAULT NULL, p_excerpt text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_url text := 'https://seuprojetoref.supabase.co/functions/v1/notify-task-assignee';
  v_anon text := 'SUA_CHAVE_ANON_SUPABASE_AQUI';
  v_due date;
BEGIN
  IF p_event IN ('created','reassigned') THEN
    SELECT due_date INTO v_due FROM public.agency_tasks WHERE id = p_task_id;
    IF v_due IS NOT NULL AND v_due > (now() AT TIME ZONE 'America/Sao_Paulo')::date + 7 THEN
      RETURN;
    END IF;
  END IF;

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
  NULL;
END;
$fn$;