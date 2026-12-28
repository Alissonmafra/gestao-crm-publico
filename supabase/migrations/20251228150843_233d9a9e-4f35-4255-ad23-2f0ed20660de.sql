-- Remover policies antigas de INSERT/UPDATE/DELETE que só permitiam admins
DROP POLICY IF EXISTS "Admins podem criar etapas" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Admins podem atualizar etapas" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Admins podem deletar etapas" ON public.pipeline_stages;
DROP POLICY IF EXISTS "Usuários podem ver etapas da sua account" ON public.pipeline_stages;

-- Usuários podem ver etapas da sua account (via account_users)
CREATE POLICY "Usuários podem ver etapas da sua account"
ON public.pipeline_stages
FOR SELECT
USING (
  account_id IN (
    SELECT account_id 
    FROM public.account_users
    WHERE user_id = auth.uid()
  )
);

-- Usuários podem criar etapas na sua account (via account_users)
CREATE POLICY "Users podem criar etapas na sua account"
ON public.pipeline_stages
FOR INSERT
WITH CHECK (
  account_id IN (
    SELECT account_id 
    FROM public.account_users
    WHERE user_id = auth.uid()
  )
);

-- Usuários podem atualizar etapas da sua account
CREATE POLICY "Users podem atualizar etapas da sua account"
ON public.pipeline_stages
FOR UPDATE
USING (
  account_id IN (
    SELECT account_id 
    FROM public.account_users
    WHERE user_id = auth.uid()
  )
);

-- Usuários podem deletar etapas da sua account
CREATE POLICY "Users podem deletar etapas da sua account"
ON public.pipeline_stages
FOR DELETE
USING (
  account_id IN (
    SELECT account_id 
    FROM public.account_users
    WHERE user_id = auth.uid()
  )
);

-- Admins globais podem gerenciar todas as etapas
CREATE POLICY "Admins podem gerenciar todas as etapas"
ON public.pipeline_stages
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Função para criar etapas padrão
CREATE OR REPLACE FUNCTION public.create_default_pipeline_stages(p_account_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  INSERT INTO public.pipeline_stages (account_id, name, order_index, color)
  VALUES
    (p_account_id, 'Novo Lead',    0, '#2563eb'),
    (p_account_id, 'Qualificado',  1, '#8b5cf6'),
    (p_account_id, 'Proposta',     2, '#e11d48'),
    (p_account_id, 'Negociação',   3, '#f97316'),
    (p_account_id, 'Ganho',        4, '#16a34a'),
    (p_account_id, 'Perdido',      5, '#ef4444');
END;
$$;

-- Trigger para criar etapas automaticamente em novas accounts
CREATE OR REPLACE FUNCTION public.create_pipeline_stages_on_account()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = 'public'
AS $$
BEGIN
  PERFORM public.create_default_pipeline_stages(NEW.id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_create_pipeline_stages_on_account ON public.accounts;

CREATE TRIGGER trg_create_pipeline_stages_on_account
AFTER INSERT ON public.accounts
FOR EACH ROW
EXECUTE FUNCTION public.create_pipeline_stages_on_account();

-- Criar etapas padrão para accounts que ainda não têm
DO $$
DECLARE
  acc RECORD;
BEGIN
  FOR acc IN
    SELECT a.id
    FROM public.accounts a
    WHERE NOT EXISTS (
      SELECT 1 FROM public.pipeline_stages ps
      WHERE ps.account_id = a.id
    )
  LOOP
    PERFORM public.create_default_pipeline_stages(acc.id);
  END LOOP;
END;
$$;