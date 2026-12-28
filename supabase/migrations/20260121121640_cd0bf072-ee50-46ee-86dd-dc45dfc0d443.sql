-- Create table for niche options
CREATE TABLE public.lead_niche_options (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL,
  name text NOT NULL,
  order_index integer NOT NULL DEFAULT 0,
  created_at timestamptz DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.lead_niche_options ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Admins podem gerenciar todas as opções de nicho" ON public.lead_niche_options
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Usuários podem ver opções de nicho da sua account" ON public.lead_niche_options
  FOR SELECT USING (account_id = get_user_account_id());

CREATE POLICY "Usuários podem criar opções de nicho na sua account" ON public.lead_niche_options
  FOR INSERT WITH CHECK (account_id = get_user_account_id());

CREATE POLICY "Usuários podem atualizar opções de nicho da sua account" ON public.lead_niche_options
  FOR UPDATE USING (account_id = get_user_account_id());

CREATE POLICY "Usuários podem deletar opções de nicho da sua account" ON public.lead_niche_options
  FOR DELETE USING (account_id = get_user_account_id());

-- Enable Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.lead_niche_options;

-- Add nicho column to leads table
ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS nicho text;

COMMENT ON COLUMN public.leads.nicho IS 'Nicho/segmento do cliente';