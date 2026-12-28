
CREATE TABLE IF NOT EXISTS public.whatsapp_send_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  instance_name text NOT NULL,
  phone text NOT NULL,
  message text NOT NULL,
  task_id uuid REFERENCES public.agency_tasks(id) ON DELETE SET NULL,
  event_type text NOT NULL,
  recipient_user_id uuid,
  status text NOT NULL DEFAULT 'pending',
  attempts int NOT NULL DEFAULT 0,
  scheduled_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT ALL ON public.whatsapp_send_queue TO service_role;

ALTER TABLE public.whatsapp_send_queue ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view queue" ON public.whatsapp_send_queue
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));

CREATE INDEX IF NOT EXISTS idx_wa_queue_status_scheduled
  ON public.whatsapp_send_queue (status, scheduled_at);
CREATE INDEX IF NOT EXISTS idx_wa_queue_instance_scheduled
  ON public.whatsapp_send_queue (instance_name, scheduled_at);
