-- Tabela para armazenar conexões OAuth do Google Calendar
CREATE TABLE public.google_calendar_connections (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  access_token TEXT NOT NULL,
  refresh_token TEXT,
  token_expires_at TIMESTAMP WITH TIME ZONE,
  calendar_id TEXT DEFAULT 'primary',
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(account_id)
);

-- Tabela para armazenar os agendamentos
CREATE TABLE public.appointments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  account_id UUID NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  lead_id UUID REFERENCES public.leads(id) ON DELETE SET NULL,
  google_event_id TEXT,
  title TEXT NOT NULL,
  description TEXT,
  start_time TIMESTAMP WITH TIME ZONE NOT NULL,
  end_time TIMESTAMP WITH TIME ZONE NOT NULL,
  location TEXT,
  attendee_email TEXT,
  attendee_name TEXT,
  attendee_phone TEXT,
  status TEXT DEFAULT 'scheduled',
  reminder_sent BOOLEAN DEFAULT false,
  created_by UUID,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.google_calendar_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.appointments ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para google_calendar_connections
CREATE POLICY "Users can view their account's calendar connections"
ON public.google_calendar_connections
FOR SELECT
USING (
  account_id IN (SELECT public.get_user_accounts())
  OR public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Users can insert calendar connections for their account"
ON public.google_calendar_connections
FOR INSERT
WITH CHECK (
  account_id IN (SELECT public.get_user_accounts())
  OR public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Users can update their account's calendar connections"
ON public.google_calendar_connections
FOR UPDATE
USING (
  account_id IN (SELECT public.get_user_accounts())
  OR public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Users can delete their account's calendar connections"
ON public.google_calendar_connections
FOR DELETE
USING (
  account_id IN (SELECT public.get_user_accounts())
  OR public.has_role(auth.uid(), 'admin')
);

-- Políticas RLS para appointments
CREATE POLICY "Users can view their account's appointments"
ON public.appointments
FOR SELECT
USING (
  account_id IN (SELECT public.get_user_accounts())
  OR public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Users can create appointments for their account"
ON public.appointments
FOR INSERT
WITH CHECK (
  account_id IN (SELECT public.get_user_accounts())
  OR public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Users can update their account's appointments"
ON public.appointments
FOR UPDATE
USING (
  account_id IN (SELECT public.get_user_accounts())
  OR public.has_role(auth.uid(), 'admin')
);

CREATE POLICY "Users can delete their account's appointments"
ON public.appointments
FOR DELETE
USING (
  account_id IN (SELECT public.get_user_accounts())
  OR public.has_role(auth.uid(), 'admin')
);

-- Triggers para updated_at
CREATE TRIGGER update_google_calendar_connections_updated_at
BEFORE UPDATE ON public.google_calendar_connections
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_appointments_updated_at
BEFORE UPDATE ON public.appointments
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

-- Índices para melhor performance
CREATE INDEX idx_appointments_account_id ON public.appointments(account_id);
CREATE INDEX idx_appointments_lead_id ON public.appointments(lead_id);
CREATE INDEX idx_appointments_start_time ON public.appointments(start_time);
CREATE INDEX idx_appointments_google_event_id ON public.appointments(google_event_id);
CREATE INDEX idx_google_calendar_connections_account_id ON public.google_calendar_connections(account_id);