-- Geração imediata do Cardápio Digital (cliente novo elegível, ou cliente existente que
-- ganhou serviço/canal) — chamada via RPC pelo front (AdminClientes.tsx) depois de salvar.
-- template_item_id em agency_tasks deixa rastreável de qual item do modelo cada tarefa
-- única veio, o que permite achar as tarefas [por canal] já abertas quando um canal novo
-- é adicionado, e também ligar as dependências reais entre tarefas.
ALTER TABLE agency_tasks ADD COLUMN IF NOT EXISTS template_item_id uuid REFERENCES agency_task_template_items(id) ON DELETE SET NULL;

DROP FUNCTION IF EXISTS public.ensure_cardapio_setup(uuid);
CREATE OR REPLACE FUNCTION public.ensure_cardapio_setup(p_account_id uuid, p_retroactive boolean DEFAULT false)
RETURNS TABLE(onboarding_created integer, series_created integer, tasks_generated integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
-- p_retroactive=true (backfill de cliente já cadastrado antes do sistema existir): os
-- 21 itens de onboarding nascem como 'em_revisao' em vez de 'a_fazer' — reaproveita o
-- status "Em Revisão" que já existe, pra não precisar de um status novo só pra isso.
DECLARE
  v_client agency_clients%ROWTYPE;
  v_onboarding_tmpl uuid;
  v_onb_created integer := 0;
  v_series_created integer := 0;
  v_generated integer := 0;
  v_item record;
  v_series_id uuid;
  v_end date;
  v_channels text[];
  v_start date;
  v_dom integer;
  v_last_day integer;
  v_month_date date;
BEGIN
  SELECT * INTO v_client FROM agency_clients WHERE account_id = p_account_id;
  IF NOT FOUND OR v_client.status = 'cancelado'
     OR NOT (v_client.has_marketplace_management OR v_client.has_own_menu_management) THEN
    RETURN QUERY SELECT 0, 0, 0; RETURN;
  END IF;

  v_end := CASE WHEN v_client.end_date > CURRENT_DATE THEN v_client.end_date ELSE (CURRENT_DATE + INTERVAL '12 months')::date END;
  v_channels := array_remove(ARRAY[
    CASE WHEN v_client.has_ifood THEN 'iFood' END,
    CASE WHEN v_client.has_99food THEN '99Food' END,
    CASE WHEN v_client.has_keeta THEN 'Keeta' END,
    CASE WHEN v_client.has_own_menu_channel THEN 'Cardápio Próprio' END
  ], NULL);

  -- ---- 1) Onboarding – Cardápio Digital (uma vez só) ----
  SELECT id INTO v_onboarding_tmpl FROM agency_task_templates WHERE name = 'Onboarding – Cardápio Digital';
  IF v_onboarding_tmpl IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM agency_tasks WHERE account_id = p_account_id AND template_id = v_onboarding_tmpl
  ) THEN
    FOR v_item IN SELECT * FROM agency_task_template_items WHERE template_id = v_onboarding_tmpl ORDER BY order_index LOOP
      DECLARE v_task_id uuid;
      BEGIN
        INSERT INTO agency_tasks (
          title, account_id, assigned_to_staff_id, responsible_role, area, priority, status,
          start_date, due_date, recurrence, template_id, template_item_id, created_by
        ) VALUES (
          v_item.title, p_account_id, v_client.cardapio_responsible_id, 'cardapio', v_item.area, v_item.priority,
          (CASE WHEN p_retroactive THEN 'em_revisao' ELSE 'a_fazer' END)::task_status,
          CURRENT_DATE, CURRENT_DATE + v_item.due_offset_days, 'unica', v_onboarding_tmpl, v_item.id, auth.uid()
        )
        RETURNING id INTO v_task_id;
        v_onb_created := v_onb_created + 1;

        IF v_item.checklist IS NOT NULL AND jsonb_array_length(v_item.checklist) > 0 THEN
          IF v_item.checklist_per_channel AND array_length(v_channels, 1) > 0 THEN
            INSERT INTO agency_task_checklist (task_id, label, order_index)
            SELECT v_task_id, COALESCE(elem->>'label','') || ' — ' || ch, (ord-1)*array_length(v_channels,1) + chi - 1
            FROM jsonb_array_elements(v_item.checklist) WITH ORDINALITY AS t(elem, ord)
            CROSS JOIN LATERAL unnest(v_channels) WITH ORDINALITY AS c(ch, chi)
            WHERE COALESCE(elem->>'label','') <> '';
          ELSE
            INSERT INTO agency_task_checklist (task_id, label, order_index)
            SELECT v_task_id, COALESCE(elem->>'label',''), (ord-1)::int
            FROM jsonb_array_elements(v_item.checklist) WITH ORDINALITY AS t(elem, ord)
            WHERE COALESCE(elem->>'label','') <> '';
          END IF;
        END IF;
      END;
    END LOOP;

    INSERT INTO agency_task_dependencies (task_id, depends_on_task_id)
    SELECT t1.id, t2.id
      FROM agency_task_template_item_dependencies d
      JOIN agency_tasks t1 ON t1.template_item_id = d.item_id AND t1.account_id = p_account_id
      JOIN agency_tasks t2 ON t2.template_item_id = d.depends_on_item_id AND t2.account_id = p_account_id
    ON CONFLICT DO NOTHING;
  END IF;

  -- ---- 2) Recorrentes (Diária, Semanal auto-distribuída, Mensal) ----
  FOR v_item IN
    SELECT it.* FROM agency_task_template_items it
    JOIN agency_task_templates t ON t.id = it.template_id
    WHERE t.name IN ('Cardápio – Verificação Diária de Marketplace', 'Cardápio – Otimização Semanal', 'Cardápio – Relatório Mensal de Marketplace')
  LOOP
    IF NOT EXISTS (SELECT 1 FROM agency_task_series WHERE account_id = p_account_id AND template_item_id = v_item.id) THEN
      -- item mensal/trimestral de dia fixo (ex.: Relatório Mensal, dia 1): a série só
      -- deve começar a valer na PRÓXIMA ocorrência daquele dia, não hoje — senão o
      -- motor genérico gera o card imediatamente em vez de esperar o dia 1 de verdade
      -- (mesmo cálculo que useApplyTemplate já faz em JS pro Tráfego Pago/CS).
      v_start := CURRENT_DATE;
      IF v_item.recurrence IN ('mensal', 'trimestral') AND v_item.weekdays IS NOT NULL AND array_length(v_item.weekdays, 1) > 0 THEN
        v_dom := v_item.weekdays[1];
        v_month_date := date_trunc('month', CURRENT_DATE)::date;
        v_last_day := EXTRACT(DAY FROM (v_month_date + INTERVAL '1 month - 1 day'))::int;
        v_start := v_month_date + (LEAST(v_dom, v_last_day) - 1);
        IF v_start < CURRENT_DATE THEN
          v_month_date := (v_month_date + INTERVAL '1 month')::date;
          v_last_day := EXTRACT(DAY FROM (v_month_date + INTERVAL '1 month - 1 day'))::int;
          v_start := v_month_date + (LEAST(v_dom, v_last_day) - 1);
        END IF;
      END IF;

      INSERT INTO agency_task_series (
        account_id, title, area, priority, recurrence_type, weekdays, business_days_only,
        start_date, end_date, end_source, active, responsible_role, auto_distribute,
        checklist_per_channel, monday_note, template_id, template_item_id
      ) VALUES (
        p_account_id, v_item.title, v_item.area, v_item.priority, v_item.recurrence, v_item.weekdays, false,
        v_start, v_end, 'manual', true, 'cardapio', COALESCE(v_item.auto_distribute, false),
        COALESCE(v_item.checklist_per_channel, false), v_item.monday_note, v_item.template_id, v_item.id
      )
      RETURNING id INTO v_series_id;
      v_series_created := v_series_created + 1;
      IF NOT COALESCE(v_item.auto_distribute, false) THEN
        v_generated := v_generated + COALESCE(generate_series_occurrences(v_series_id), 0);
      END IF;
    END IF;
  END LOOP;

  RETURN QUERY SELECT v_onb_created, v_series_created, v_generated;
END;
$$;

-- "Marcar onboarding como já realizado" — conclui em lote os itens selecionados (ou
-- todos, se nenhum id for passado), respeitando a ordem de dependência (repete em
-- passadas até estabilizar, em vez de assumir uma ordem pronta).
CREATE OR REPLACE FUNCTION public.bulk_complete_cardapio_onboarding(p_account_id uuid, p_task_ids uuid[] DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_onboarding_tmpl uuid;
  v_total integer := 0;
  v_pass integer;
BEGIN
  SELECT id INTO v_onboarding_tmpl FROM agency_task_templates WHERE name = 'Onboarding – Cardápio Digital';
  LOOP
    WITH candidates AS (
      SELECT t.id FROM agency_tasks t
       WHERE t.account_id = p_account_id AND t.template_id = v_onboarding_tmpl
         AND t.status <> 'concluido'
         AND (p_task_ids IS NULL OR t.id = ANY(p_task_ids))
         AND NOT EXISTS (
           SELECT 1 FROM agency_task_dependencies d JOIN agency_tasks bt ON bt.id = d.depends_on_task_id
            WHERE d.task_id = t.id AND bt.status <> 'concluido'
         )
    ), done AS (
      UPDATE agency_tasks SET status = 'concluido', completed_at = now(), completed_by = auth.uid()
       WHERE id IN (SELECT id FROM candidates)
      RETURNING 1
    )
    SELECT count(*) INTO v_pass FROM done;
    v_total := v_total + v_pass;
    EXIT WHEN v_pass = 0;
  END LOOP;
  RETURN v_total;
END;
$$;

-- Canal novo adicionado num cliente existente: injeta a linha do canal no checklist das
-- tarefas [por canal] já abertas (sem duplicar se já existir), sem mexer no resto.
CREATE OR REPLACE FUNCTION public.add_channel_to_open_cardapio_checklists(p_account_id uuid, p_channel text)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_task record;
  v_count integer := 0;
  v_max_order integer;
BEGIN
  FOR v_task IN
    SELECT t.id, it.checklist
    FROM agency_tasks t
    JOIN agency_task_template_items it ON it.id = t.template_item_id
    WHERE t.account_id = p_account_id AND t.status <> 'concluido' AND NOT t.archived
      AND it.checklist_per_channel AND it.checklist IS NOT NULL AND jsonb_array_length(it.checklist) > 0
  LOOP
    SELECT COALESCE(MAX(order_index), -1) INTO v_max_order FROM agency_task_checklist WHERE task_id = v_task.id;
    INSERT INTO agency_task_checklist (task_id, label, order_index)
    SELECT v_task.id, COALESCE(elem->>'label','') || ' — ' || p_channel, v_max_order + ROW_NUMBER() OVER ()
    FROM jsonb_array_elements(v_task.checklist) AS elem
    WHERE COALESCE(elem->>'label','') <> ''
      AND NOT EXISTS (
        SELECT 1 FROM agency_task_checklist c
        WHERE c.task_id = v_task.id AND c.label = COALESCE(elem->>'label','') || ' — ' || p_channel
      );
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;
