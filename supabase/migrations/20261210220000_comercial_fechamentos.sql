-- Módulo Comercial (Fase 6): Fechamentos — da proposta fechada ao cliente.
--
-- 1) commercial_docs ganha a coleção 'fechamentos' (um doc por negócio
--    fechado: proposta/diagnóstico de origem, linha e serviços, valores,
--    condições de pagamento, início, vencimento, status, token do link de
--    cadastro, agency_client_id quando vira cliente e o rascunho do contrato).
--    A RLS de commercial_docs (can_access_commercial) continua valendo.
--
-- 2) commercial_closing_private guarda o CADASTRO que o cliente preenche
--    (razão social, CNPJ/CPF, endereço, representante): dado sensível, por isso
--    fora de commercial_docs. Lê e escreve só gestor do Comercial
--    (is_commercial_manager). O link público grava aqui pela edge function
--    commercial-closing-public, com a service role.

-- O CHECK de colecao tem nome variável: apaga qualquer CHECK que olhe para colecao.
DO $$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
     WHERE conrelid = 'public.commercial_docs'::regclass
       AND contype = 'c'
       AND pg_get_constraintdef(oid) ILIKE '%colecao%'
  LOOP
    EXECUTE format('ALTER TABLE public.commercial_docs DROP CONSTRAINT %I', c.conname);
  END LOOP;
END $$;

ALTER TABLE public.commercial_docs ADD CONSTRAINT commercial_docs_colecao_check
  CHECK (colecao IN ('servicos', 'linhas', 'config', 'propostas', 'links', 'diagnosticos', 'funil-manual', 'funil-config', 'fechamentos'));

-- O link de cadastro é procurado pelo token (e não pode repetir).
CREATE UNIQUE INDEX IF NOT EXISTS commercial_docs_fechamento_token_idx
  ON public.commercial_docs ((data->>'cadastroToken'))
  WHERE colecao = 'fechamentos' AND data ? 'cadastroToken';

CREATE TABLE IF NOT EXISTS public.commercial_closing_private (
  fechamento_id text PRIMARY KEY CHECK (char_length(fechamento_id) BETWEEN 1 AND 80),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  -- 'link' quando veio do formulário público; 'equipe' quando um gestor digitou
  origem text NOT NULL DEFAULT 'equipe' CHECK (origem IN ('link', 'equipe')),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.commercial_closing_private TO authenticated;
GRANT ALL ON public.commercial_closing_private TO service_role;
REVOKE ALL ON public.commercial_closing_private FROM anon;
ALTER TABLE public.commercial_closing_private ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Gestor do Comercial vê cadastros" ON public.commercial_closing_private;
CREATE POLICY "Gestor do Comercial vê cadastros" ON public.commercial_closing_private
  FOR SELECT TO authenticated USING (public.is_commercial_manager());
DROP POLICY IF EXISTS "Gestor do Comercial cria cadastros" ON public.commercial_closing_private;
CREATE POLICY "Gestor do Comercial cria cadastros" ON public.commercial_closing_private
  FOR INSERT TO authenticated WITH CHECK (public.is_commercial_manager());
DROP POLICY IF EXISTS "Gestor do Comercial edita cadastros" ON public.commercial_closing_private;
CREATE POLICY "Gestor do Comercial edita cadastros" ON public.commercial_closing_private
  FOR UPDATE TO authenticated
  USING (public.is_commercial_manager())
  WITH CHECK (public.is_commercial_manager());
DROP POLICY IF EXISTS "Gestor do Comercial apaga cadastros" ON public.commercial_closing_private;
CREATE POLICY "Gestor do Comercial apaga cadastros" ON public.commercial_closing_private
  FOR DELETE TO authenticated USING (public.is_commercial_manager());

DROP TRIGGER IF EXISTS trg_commercial_closing_private_updated_at ON public.commercial_closing_private;
CREATE TRIGGER trg_commercial_closing_private_updated_at
  BEFORE UPDATE ON public.commercial_closing_private
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
