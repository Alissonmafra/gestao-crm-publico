-- 1) Tabela de funis
CREATE TABLE IF NOT EXISTS public.pipelines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text,
  color text DEFAULT '#2563eb',
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.pipelines TO authenticated;
GRANT ALL ON public.pipelines TO service_role;

ALTER TABLE public.pipelines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Account members view pipelines"
ON public.pipelines FOR SELECT TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Account members insert pipelines"
ON public.pipelines FOR INSERT TO authenticated
WITH CHECK (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Account members update pipelines"
ON public.pipelines FOR UPDATE TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE POLICY "Account members delete pipelines"
ON public.pipelines FOR DELETE TO authenticated
USING (
  public.user_belongs_to_account(account_id)
  OR public.user_has_staff_access(account_id)
  OR public.has_role(auth.uid(), 'admin'::app_role)
);

CREATE TRIGGER trg_pipelines_updated_at
BEFORE UPDATE ON public.pipelines
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 2) Etapas: pipeline_id + stage_type
ALTER TABLE public.pipeline_stages
  ADD COLUMN IF NOT EXISTS pipeline_id uuid REFERENCES public.pipelines(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS stage_type text NOT NULL DEFAULT 'normal',
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.pipeline_stages
  DROP CONSTRAINT IF EXISTS pipeline_stages_stage_type_check;
ALTER TABLE public.pipeline_stages
  ADD CONSTRAINT pipeline_stages_stage_type_check
  CHECK (stage_type IN ('normal','ganho','perdido'));

DROP TRIGGER IF EXISTS trg_pipeline_stages_updated_at ON public.pipeline_stages;
CREATE TRIGGER trg_pipeline_stages_updated_at
BEFORE UPDATE ON public.pipeline_stages
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) Backfill: um funil "Funil de Vendas" por conta que tem etapas
INSERT INTO public.pipelines (account_id, name, description, is_default, is_active)
SELECT DISTINCT s.account_id, 'Funil de Vendas', 'Funil migrado do CRM original', true, true
FROM public.pipeline_stages s
WHERE s.account_id IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM public.pipelines p WHERE p.account_id = s.account_id);

UPDATE public.pipeline_stages s
SET pipeline_id = p.id
FROM public.pipelines p
WHERE s.pipeline_id IS NULL
  AND s.account_id IS NOT NULL
  AND p.account_id = s.account_id
  AND p.is_default = true;

-- tipos especiais a partir dos nomes atuais
UPDATE public.pipeline_stages
SET stage_type = 'ganho'
WHERE stage_type = 'normal' AND lower(name) IN ('ganho','ganhos','fechado','vendido','reativado','parceria fechada');

UPDATE public.pipeline_stages
SET stage_type = 'perdido'
WHERE stage_type = 'normal' AND lower(name) IN ('perdido','perdidos','sem interesse');

-- etapas órfãs (sem conta) não têm funil possível
UPDATE public.leads
SET stage_id = NULL
WHERE stage_id IN (SELECT id FROM public.pipeline_stages WHERE account_id IS NULL);

DELETE FROM public.pipeline_stages WHERE account_id IS NULL;

-- 4) leads.pipeline_id
ALTER TABLE public.leads
  ADD COLUMN IF NOT EXISTS pipeline_id uuid REFERENCES public.pipelines(id) ON DELETE SET NULL;

UPDATE public.leads l
SET pipeline_id = s.pipeline_id
FROM public.pipeline_stages s
WHERE l.stage_id = s.id AND l.pipeline_id IS NULL AND s.pipeline_id IS NOT NULL;

UPDATE public.leads l
SET pipeline_id = p.id
FROM public.pipelines p
WHERE l.pipeline_id IS NULL
  AND l.account_id = p.account_id
  AND p.is_default = true;

-- 5) Integridade: pipeline_id sempre derivado da etapa
CREATE OR REPLACE FUNCTION public.sync_lead_pipeline()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_stage_pipeline uuid;
BEGIN
  IF NEW.stage_id IS NOT NULL THEN
    SELECT pipeline_id INTO v_stage_pipeline
    FROM public.pipeline_stages WHERE id = NEW.stage_id;

    IF v_stage_pipeline IS NOT NULL THEN
      NEW.pipeline_id := v_stage_pipeline;
    END IF;
  END IF;

  IF NEW.pipeline_id IS NULL AND NEW.account_id IS NOT NULL THEN
    SELECT id INTO NEW.pipeline_id
    FROM public.pipelines
    WHERE account_id = NEW.account_id AND is_default = true AND is_active = true
    LIMIT 1;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_lead_pipeline ON public.leads;
CREATE TRIGGER trg_sync_lead_pipeline
BEFORE INSERT OR UPDATE OF stage_id, pipeline_id, account_id ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.sync_lead_pipeline();

-- 6) Histórico de movimentação
CREATE OR REPLACE FUNCTION public.log_lead_pipeline_move()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor text;
  v_old_pipeline text;
  v_new_pipeline text;
  v_old_stage text;
  v_new_stage text;
  v_msg text;
BEGIN
  IF NEW.account_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.pipeline_id IS NOT DISTINCT FROM OLD.pipeline_id
     AND NEW.stage_id IS NOT DISTINCT FROM OLD.stage_id THEN
    RETURN NEW;
  END IF;

  SELECT COALESCE(p.full_name, p.email) INTO v_actor
  FROM public.profiles p WHERE p.id = auth.uid();

  SELECT name INTO v_old_pipeline FROM public.pipelines WHERE id = OLD.pipeline_id;
  SELECT name INTO v_new_pipeline FROM public.pipelines WHERE id = NEW.pipeline_id;
  SELECT name INTO v_old_stage FROM public.pipeline_stages WHERE id = OLD.stage_id;
  SELECT name INTO v_new_stage FROM public.pipeline_stages WHERE id = NEW.stage_id;

  IF NEW.pipeline_id IS DISTINCT FROM OLD.pipeline_id THEN
    v_msg := 'Lead transferido do funil ' || COALESCE(v_old_pipeline,'—') || ' / ' || COALESCE(v_old_stage,'—')
             || ' para ' || COALESCE(v_new_pipeline,'—') || ' / ' || COALESCE(v_new_stage,'—');
  ELSE
    v_msg := 'Etapa alterada de ' || COALESCE(v_old_stage,'—') || ' para ' || COALESCE(v_new_stage,'—');
  END IF;

  IF v_actor IS NOT NULL THEN
    v_msg := v_msg || ' por ' || v_actor;
  END IF;

  INSERT INTO public.lead_interactions (lead_id, account_id, message, canal, origem, direction)
  VALUES (NEW.id, NEW.account_id, v_msg, 'sistema', 'sistema', 'internal');

  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_log_lead_pipeline_move ON public.leads;
CREATE TRIGGER trg_log_lead_pipeline_move
AFTER UPDATE OF stage_id, pipeline_id ON public.leads
FOR EACH ROW EXECUTE FUNCTION public.log_lead_pipeline_move();

-- 7) Restrições e índices
ALTER TABLE public.pipeline_stages ALTER COLUMN pipeline_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_pipelines_account ON public.pipelines(account_id);
CREATE INDEX IF NOT EXISTS idx_pipeline_stages_pipeline ON public.pipeline_stages(pipeline_id, order_index);
CREATE INDEX IF NOT EXISTS idx_leads_account_pipeline_stage ON public.leads(account_id, pipeline_id, stage_id);