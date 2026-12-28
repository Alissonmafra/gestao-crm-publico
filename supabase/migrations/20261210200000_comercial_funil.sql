-- Módulo Comercial (Fase 5): Funil Comercial.
-- Os números automáticos vêm ao vivo do Funil Agência da Central de Ads, pela
-- edge function commercial-funnel (nada é gravado aqui). Esta migração só
-- abre duas coleções novas em commercial_docs:
--   funil-manual  lançamentos manuais por semana (id = 'AAAA-MM-S1'..'S5');
--                 vencem o automático campo a campo
--   funil-config  personalização do painel (id = 'atual')
-- A RLS de commercial_docs (can_access_commercial) continua valendo; quem
-- edita (gestor do Comercial) é decidido na tela, como nas outras coleções.

-- O CHECK original foi criado inline (nome gerado pelo Postgres); apaga
-- qualquer CHECK da tabela que olhe para colecao, seja qual for o nome.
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
  CHECK (colecao IN ('servicos', 'linhas', 'config', 'propostas', 'links', 'diagnosticos', 'funil-manual', 'funil-config'));
