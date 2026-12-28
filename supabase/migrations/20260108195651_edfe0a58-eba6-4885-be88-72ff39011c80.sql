-- Adicionar campos de política de duplicidade na tabela accounts
ALTER TABLE public.accounts
ADD COLUMN lead_duplicate_policy text NOT NULL DEFAULT 'single',
ADD COLUMN lead_duplicate_days integer DEFAULT 30;

-- Adicionar constraint para valores válidos
ALTER TABLE public.accounts
ADD CONSTRAINT accounts_lead_duplicate_policy_check 
CHECK (lead_duplicate_policy IN ('single', 'time_window', 'always'));

-- Adicionar campo ultima_interacao_at na tabela leads
ALTER TABLE public.leads
ADD COLUMN ultima_interacao_at timestamp with time zone;

-- Criar tabela de histórico de interações
CREATE TABLE public.lead_interactions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  lead_id uuid NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  message text,
  canal text DEFAULT 'WhatsApp',
  origem text,
  push_name text,
  created_at timestamp with time zone DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.lead_interactions ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para lead_interactions
CREATE POLICY "Admins podem gerenciar todas as interacoes"
ON public.lead_interactions FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Usuarios podem ver interacoes da sua account"
ON public.lead_interactions FOR SELECT
USING (account_id = get_user_account_id());

CREATE POLICY "Usuarios podem criar interacoes na sua account"
ON public.lead_interactions FOR INSERT
WITH CHECK (account_id = get_user_account_id());

-- Habilitar realtime para lead_interactions
ALTER PUBLICATION supabase_realtime ADD TABLE public.lead_interactions;