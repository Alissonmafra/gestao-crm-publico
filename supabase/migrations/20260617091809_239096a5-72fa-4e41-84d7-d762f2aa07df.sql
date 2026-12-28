CREATE OR REPLACE FUNCTION public.trigger_notify_new_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.assigned_to_staff_id IS NOT NULL THEN
    BEGIN
      PERFORM net.http_post(
        url     := 'https://seuprojetoref.supabase.co/functions/v1/whatsapp-task-notify',
        headers := jsonb_build_object(
          'Content-Type',  'application/json',
          'Authorization', 'Bearer SUA_CHAVE_ANON_SUPABASE_AQUI'
        ),
        body    := jsonb_build_object('mode','new_task','task_id', NEW.id::text)
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$;