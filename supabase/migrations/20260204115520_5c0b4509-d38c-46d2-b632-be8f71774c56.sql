-- Create appointment_notifications table
CREATE TABLE public.appointment_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL,
  appointment_id uuid NOT NULL REFERENCES public.appointments(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel IN ('whatsapp', 'email')),
  type text NOT NULL CHECK (type IN ('confirmation', 'reminder_24h', 'reminder_2h')),
  send_at timestamptz NOT NULL,
  sent_at timestamptz,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed', 'canceled')),
  error_message text,
  payload jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);

-- Create index for efficient querying of pending notifications
CREATE INDEX appointment_notifications_pending_idx 
ON public.appointment_notifications (status, send_at) 
WHERE status = 'pending';

-- Create index for appointment lookups
CREATE INDEX appointment_notifications_appointment_idx 
ON public.appointment_notifications (appointment_id);

-- Enable RLS
ALTER TABLE public.appointment_notifications ENABLE ROW LEVEL SECURITY;

-- RLS Policies
-- Admins can manage all notifications
CREATE POLICY "Admins podem gerenciar todas as notificações"
ON public.appointment_notifications
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Users can view notifications from their account
CREATE POLICY "Usuários podem ver notificações da sua account"
ON public.appointment_notifications
FOR SELECT
USING (account_id IN (SELECT get_user_accounts()));

-- Users can create notifications for their account
CREATE POLICY "Usuários podem criar notificações na sua account"
ON public.appointment_notifications
FOR INSERT
WITH CHECK (account_id IN (SELECT get_user_accounts()));

-- Users can update notifications from their account
CREATE POLICY "Usuários podem atualizar notificações da sua account"
ON public.appointment_notifications
FOR UPDATE
USING (account_id IN (SELECT get_user_accounts()));