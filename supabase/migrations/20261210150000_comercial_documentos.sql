-- Módulo Comercial (Fase 2+): os cadastros do comercial guardados como
-- documentos JSON, um por (colecao, id) — o mesmo formato do Agência Hub, de
-- onde as telas vieram:
--   servicos     catálogo de serviços (sobrepõe o padrão do código)
--   linhas       linhas de serviço/planos (inclui alvo/piso: dado INTERNO)
--   config       'bonus' (lista de bônus)
--   propostas    propostas geradas (com snapshot da linha e do catálogo)
--   links        links públicos de proposta (id = token)
--   diagnosticos fichas de diagnóstico (Fase 3)
-- Acesso: só quem tem o Comercial (can_access_commercial). O link público
-- NÃO lê esta tabela direto: passa pela edge function
-- commercial-proposal-public, que devolve só os campos que o cliente pode ver.

CREATE TABLE IF NOT EXISTS public.commercial_docs (
  colecao text NOT NULL CHECK (colecao IN ('servicos', 'linhas', 'config', 'propostas', 'links', 'diagnosticos')),
  id text NOT NULL CHECK (char_length(id) BETWEEN 1 AND 80),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (colecao, id)
);

CREATE INDEX IF NOT EXISTS commercial_docs_updated_idx ON public.commercial_docs (colecao, updated_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.commercial_docs TO authenticated;
GRANT ALL ON public.commercial_docs TO service_role;
REVOKE ALL ON public.commercial_docs FROM anon;
ALTER TABLE public.commercial_docs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Comercial vê documentos" ON public.commercial_docs;
CREATE POLICY "Comercial vê documentos" ON public.commercial_docs
  FOR SELECT TO authenticated USING (public.can_access_commercial());
DROP POLICY IF EXISTS "Comercial cria documentos" ON public.commercial_docs;
CREATE POLICY "Comercial cria documentos" ON public.commercial_docs
  FOR INSERT TO authenticated WITH CHECK (public.can_access_commercial());
DROP POLICY IF EXISTS "Comercial edita documentos" ON public.commercial_docs;
CREATE POLICY "Comercial edita documentos" ON public.commercial_docs
  FOR UPDATE TO authenticated
  USING (public.can_access_commercial())
  WITH CHECK (public.can_access_commercial());
DROP POLICY IF EXISTS "Comercial apaga documentos" ON public.commercial_docs;
CREATE POLICY "Comercial apaga documentos" ON public.commercial_docs
  FOR DELETE TO authenticated USING (public.can_access_commercial());

DROP TRIGGER IF EXISTS trg_commercial_docs_updated_at ON public.commercial_docs;
CREATE TRIGGER trg_commercial_docs_updated_at
  BEFORE UPDATE ON public.commercial_docs
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Atualização parcial (equivale ao updateDoc do Firestore): junta as chaves
-- de primeiro nível de `patch` no documento. Roda com as permissões de quem
-- chama (RLS vale). Devolve false se o documento não existe ou se a RLS barrou.
CREATE OR REPLACE FUNCTION public.commercial_doc_patch(p_colecao text, p_id text, p_patch jsonb)
RETURNS boolean
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $$
DECLARE
  n integer;
BEGIN
  UPDATE public.commercial_docs
     SET data = data || p_patch
   WHERE colecao = p_colecao AND id = p_id;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n > 0;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.commercial_doc_patch(text, text, jsonb) FROM anon, public;
GRANT EXECUTE ON FUNCTION public.commercial_doc_patch(text, text, jsonb) TO authenticated, service_role;
