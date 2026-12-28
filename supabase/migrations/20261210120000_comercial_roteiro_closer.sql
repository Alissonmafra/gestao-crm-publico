-- Módulo Comercial (Fase 1): permissão "Comercial" por funcionário e o
-- Roteiro do closer (etapas da R1/R2, objeções e concessões).
--
-- Acesso ao Comercial é ESTRITO (diferente do resto do painel): vê quem é
-- super admin, staff owner/admin ou colaborador com can_commercial = true.
-- Editar o roteiro: só super admin ou staff owner/admin.
-- O conteúdo padrão mora no código (src/lib/comercial/roteiroSeed.ts); a
-- linha 'geral' só existe depois que alguém salva uma versão editada.

ALTER TABLE public.agency_staff
  ADD COLUMN IF NOT EXISTS can_commercial boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.can_access_commercial()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    public.has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.agency_staff
      WHERE user_id = auth.uid() AND is_active = true
        AND (role IN ('owner', 'admin') OR can_commercial = true)
    );
$$;

CREATE OR REPLACE FUNCTION public.is_commercial_manager()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT
    public.has_role(auth.uid(), 'admin'::app_role)
    OR EXISTS (
      SELECT 1 FROM public.agency_staff
      WHERE user_id = auth.uid() AND is_active = true
        AND role IN ('owner', 'admin')
    );
$$;

REVOKE EXECUTE ON FUNCTION public.can_access_commercial() FROM anon, public;
REVOKE EXECUTE ON FUNCTION public.is_commercial_manager() FROM anon, public;
GRANT EXECUTE ON FUNCTION public.can_access_commercial() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_commercial_manager() TO authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.commercial_script (
  id text PRIMARY KEY DEFAULT 'geral',
  content jsonb NOT NULL,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE ON public.commercial_script TO authenticated;
GRANT ALL ON public.commercial_script TO service_role;
ALTER TABLE public.commercial_script ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Comercial vê o roteiro" ON public.commercial_script;
CREATE POLICY "Comercial vê o roteiro" ON public.commercial_script
  FOR SELECT TO authenticated USING (public.can_access_commercial());

DROP POLICY IF EXISTS "Gestor comercial cria o roteiro" ON public.commercial_script;
CREATE POLICY "Gestor comercial cria o roteiro" ON public.commercial_script
  FOR INSERT TO authenticated WITH CHECK (public.is_commercial_manager());

DROP POLICY IF EXISTS "Gestor comercial edita o roteiro" ON public.commercial_script;
CREATE POLICY "Gestor comercial edita o roteiro" ON public.commercial_script
  FOR UPDATE TO authenticated
  USING (public.is_commercial_manager())
  WITH CHECK (public.is_commercial_manager());

DROP TRIGGER IF EXISTS trg_commercial_script_updated_at ON public.commercial_script;
CREATE TRIGGER trg_commercial_script_updated_at
  BEFORE UPDATE ON public.commercial_script
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
