-- Tarefas do Gestor de Cardápio Digital — esquema novo. Nada de area='cardapio_digital'
-- existe em produção ainda (confirmado antes de planejar), então não há dado pra migrar
-- aqui — só estrutura nova.

-- Serviços e canais do Cardápio Digital — independentes de is_food_client (que não
-- controla mais nenhum item de onboarding depois desta mudança).
ALTER TABLE public.agency_clients
  ADD COLUMN IF NOT EXISTS has_marketplace_management boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS has_own_menu_management boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS has_ifood boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS has_99food boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS has_keeta boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS has_own_menu_channel boolean NOT NULL DEFAULT false;

-- Checklist "[por canal]": cada label do checklist vira uma linha por canal ativo do
-- cliente, em vez de uma linha fixa. Genérico (não amarrado ao Cardápio Digital).
ALTER TABLE public.agency_task_template_items
  ADD COLUMN IF NOT EXISTS checklist_per_channel boolean NOT NULL DEFAULT false;
ALTER TABLE public.agency_task_series
  ADD COLUMN IF NOT EXISTS checklist_per_channel boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS monday_note text;

-- Dependência entre itens de onboarding (modelo) e entre tarefas reais (instâncias).
-- Genérico — qualquer onboarding pode usar, não só o do Cardápio.
CREATE TABLE IF NOT EXISTS public.agency_task_template_item_dependencies (
  item_id uuid NOT NULL REFERENCES public.agency_task_template_items(id) ON DELETE CASCADE,
  depends_on_item_id uuid NOT NULL REFERENCES public.agency_task_template_items(id) ON DELETE CASCADE,
  PRIMARY KEY (item_id, depends_on_item_id)
);

CREATE TABLE IF NOT EXISTS public.agency_task_dependencies (
  task_id uuid NOT NULL REFERENCES public.agency_tasks(id) ON DELETE CASCADE,
  depends_on_task_id uuid NOT NULL REFERENCES public.agency_tasks(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, depends_on_task_id)
);
CREATE INDEX IF NOT EXISTS agency_task_dependencies_depends_on_idx ON public.agency_task_dependencies(depends_on_task_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.agency_task_template_item_dependencies TO anon, authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agency_task_dependencies TO anon, authenticated, service_role;
ALTER TABLE public.agency_task_template_item_dependencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agency_task_dependencies ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Agency members manage template item dependencies" ON public.agency_task_template_item_dependencies
  FOR ALL USING (is_agency_member()) WITH CHECK (is_agency_member());
CREATE POLICY "Agency members manage task dependencies" ON public.agency_task_dependencies
  FOR ALL USING (is_agency_member()) WITH CHECK (is_agency_member());

-- Bloqueia concluir uma tarefa enquanto alguma dependência dela não está concluída. O
-- card continua visível normalmente — só a ação de concluir é barrada.
CREATE OR REPLACE FUNCTION public.block_task_completion_with_pending_deps()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_blocker text;
BEGIN
  IF NEW.status = 'concluido' AND OLD.status IS DISTINCT FROM 'concluido' THEN
    SELECT bt.title INTO v_blocker
      FROM agency_task_dependencies d
      JOIN agency_tasks bt ON bt.id = d.depends_on_task_id
     WHERE d.task_id = NEW.id AND bt.status <> 'concluido'
     LIMIT 1;
    IF v_blocker IS NOT NULL THEN
      RAISE EXCEPTION 'Conclua antes: %', v_blocker;
    END IF;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_block_task_completion_with_pending_deps ON public.agency_tasks;
CREATE TRIGGER trg_block_task_completion_with_pending_deps
  BEFORE UPDATE OF status ON public.agency_tasks
  FOR EACH ROW EXECUTE FUNCTION public.block_task_completion_with_pending_deps();
