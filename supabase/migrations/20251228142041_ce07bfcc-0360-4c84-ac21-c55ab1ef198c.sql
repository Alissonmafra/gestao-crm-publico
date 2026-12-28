-- Criar tabela de opções de interesse por account
CREATE TABLE public.lead_interest_options (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  order_index INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.lead_interest_options ENABLE ROW LEVEL SECURITY;

-- Política: Admins podem gerenciar todas as opções
CREATE POLICY "Admins podem gerenciar todas as opções de interesse"
  ON public.lead_interest_options FOR ALL
  USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Política: Usuários podem ver opções da sua account
CREATE POLICY "Usuários podem ver opções de interesse da sua account"
  ON public.lead_interest_options FOR SELECT
  USING (account_id = get_user_account_id());

-- Política: Owners/admins da account podem criar opções
CREATE POLICY "Account admins podem criar opções de interesse"
  ON public.lead_interest_options FOR INSERT
  WITH CHECK (is_account_admin(account_id));

-- Política: Owners/admins da account podem atualizar opções
CREATE POLICY "Account admins podem atualizar opções de interesse"
  ON public.lead_interest_options FOR UPDATE
  USING (is_account_admin(account_id));

-- Política: Owners/admins da account podem deletar opções
CREATE POLICY "Account admins podem deletar opções de interesse"
  ON public.lead_interest_options FOR DELETE
  USING (is_account_admin(account_id));