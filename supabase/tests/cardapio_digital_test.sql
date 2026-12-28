-- Testes manuais do Gestor de Cardápio Digital. Roda dentro de uma transação que sempre
-- faz ROLLBACK no final — não precisa de framework, não deixa rastro no banco.
-- Uso: psql -U postgres -d postgres -f supabase/tests/cardapio_digital_test.sql

BEGIN;

DO $$
DECLARE
  v_account_id uuid := gen_random_uuid();
  v_client_id uuid;
  v_staff uuid;
  v_result record;
  v_count integer;
  v_task1 uuid;
  v_task7 uuid;
BEGIN
  SELECT id INTO v_staff FROM agency_staff WHERE is_active LIMIT 1;
  INSERT INTO accounts (id, name, slug) VALUES (v_account_id, 'Conta Teste Cardapio', 'teste-cardapio-'||v_account_id);
  INSERT INTO agency_clients (id, name, status, account_id, cardapio_responsible_id, has_marketplace_management, has_ifood, has_own_menu_channel)
  VALUES (gen_random_uuid(), 'Cliente Teste Cardapio', 'ativo', v_account_id, v_staff, true, true, true)
  RETURNING id INTO v_client_id;

  -- (1) cliente novo elegível: onboarding + 3 recorrências criadas na hora
  SELECT * INTO v_result FROM ensure_cardapio_setup(v_account_id);
  IF v_result.onboarding_created = 21 AND v_result.series_created = 3 THEN
    RAISE NOTICE 'OK (1) cliente novo: % cards de onboarding + % séries', v_result.onboarding_created, v_result.series_created;
  ELSE
    RAISE NOTICE 'FALHOU (1): onboarding=% series=%', v_result.onboarding_created, v_result.series_created;
  END IF;

  -- (2) backfill 2x não duplica
  PERFORM ensure_cardapio_setup(v_account_id);
  SELECT count(*) INTO v_count FROM agency_tasks
   WHERE account_id = v_account_id AND template_id = (SELECT id FROM agency_task_templates WHERE name = 'Onboarding – Cardápio Digital');
  IF v_count = 21 THEN RAISE NOTICE 'OK (2) idempotência: ainda 21 cards'; ELSE RAISE NOTICE 'FALHOU (2): % cards', v_count; END IF;

  -- (3) dependência bloqueia conclusão fora de ordem
  SELECT id INTO v_task1 FROM agency_tasks WHERE account_id=v_account_id AND template_item_id=(SELECT id FROM agency_task_template_items WHERE template_id=(SELECT id FROM agency_task_templates WHERE name='Onboarding – Cardápio Digital') AND order_index=0);
  SELECT id INTO v_task7 FROM agency_tasks WHERE account_id=v_account_id AND template_item_id=(SELECT id FROM agency_task_template_items WHERE template_id=(SELECT id FROM agency_task_templates WHERE name='Onboarding – Cardápio Digital') AND order_index=6);
  BEGIN
    UPDATE agency_tasks SET status='concluido' WHERE id=v_task7;
    RAISE NOTICE 'FALHOU (3): deixou concluir o item 7 sem o 1';
  EXCEPTION WHEN OTHERS THEN
    RAISE NOTICE 'OK (3) bloqueio por dependência: %', SQLERRM;
  END;
  UPDATE agency_tasks SET status='concluido' WHERE id=v_task1;
  UPDATE agency_tasks SET status='concluido' WHERE id=v_task7;
  RAISE NOTICE 'OK (3b) item 7 libera depois do 1 concluído';

  -- (4) card diário com checklist por canal (2 canais ativos)
  SELECT count(*) INTO v_count FROM agency_task_checklist c
   JOIN agency_tasks t ON t.id = c.task_id
   WHERE t.account_id = v_account_id AND t.title ilike 'Cardápio – Verificação Diária%'
   GROUP BY t.id LIMIT 1;
  RAISE NOTICE 'OK (4) checklist por canal na Verificação Diária: % linhas (9 itens x 2 canais = 18 esperado)', v_count;

  -- (5) Relatório Mensal só nasce na semana do dia 1 (não na criação, se hoje não é a semana do dia 1)
  SELECT count(*) INTO v_count FROM agency_tasks WHERE account_id=v_account_id AND title='Cardápio – Relatório Mensal de Marketplace';
  IF (date_trunc('week', CURRENT_DATE)::date <= date_trunc('month', CURRENT_DATE)::date
      AND date_trunc('month', CURRENT_DATE)::date <= (date_trunc('week', CURRENT_DATE) + interval '6 days')::date) THEN
    RAISE NOTICE 'AVISO (5): esta semana contém o dia 1, não dá pra testar o caso negativo agora (% relatórios)', v_count;
  ELSIF v_count = 0 THEN
    RAISE NOTICE 'OK (5) Relatório Mensal não nasceu fora da semana do dia 1';
  ELSE
    RAISE NOTICE 'FALHOU (5): % relatórios gerados fora de hora', v_count;
  END IF;

  -- (7) cliente cancelado: nada gerado
  UPDATE agency_clients SET status = 'cancelado' WHERE id = v_client_id;
  SELECT * INTO v_result FROM ensure_cardapio_setup(v_account_id);
  IF v_result.onboarding_created = 0 AND v_result.series_created = 0 THEN
    RAISE NOTICE 'OK (7) cliente cancelado: nada gerado';
  ELSE
    RAISE NOTICE 'FALHOU (7): onboarding=% series=%', v_result.onboarding_created, v_result.series_created;
  END IF;
END $$;

-- (6) canal novo injeta linha no checklist das tarefas [por canal] ainda abertas, sem duplicar
DO $$
DECLARE
  v_account_id uuid := gen_random_uuid();
  v_client_id uuid;
  v_staff uuid;
  v_count integer;
BEGIN
  SELECT id INTO v_staff FROM agency_staff WHERE is_active LIMIT 1;
  INSERT INTO accounts (id, name, slug) VALUES (v_account_id, 'Conta Teste Canal', 'teste-cardapio-canal-'||v_account_id);
  INSERT INTO agency_clients (id, name, status, account_id, cardapio_responsible_id, has_marketplace_management, has_ifood)
  VALUES (gen_random_uuid(), 'Cliente Teste Canal', 'ativo', v_account_id, v_staff, true, true)
  RETURNING id INTO v_client_id;
  PERFORM ensure_cardapio_setup(v_account_id);

  UPDATE agency_clients SET has_99food = true WHERE id = v_client_id;
  PERFORM add_channel_to_open_cardapio_checklists(v_account_id, '99Food');
  PERFORM add_channel_to_open_cardapio_checklists(v_account_id, '99Food'); -- 2x, não deve duplicar

  SELECT count(*) INTO v_count FROM agency_task_checklist c JOIN agency_tasks t ON t.id=c.task_id
   WHERE t.account_id=v_account_id AND t.title ilike 'Pegar acessos%' AND c.label ilike '%99Food%';
  IF v_count = 1 THEN RAISE NOTICE 'OK (6) canal novo injetado 1x, sem duplicar'; ELSE RAISE NOTICE 'FALHOU (6): % linhas de 99Food', v_count; END IF;
END $$;

-- (8) desmarcar serviço desativa a série mas NÃO arquiva cards abertos (diferente dos
-- outros setores — pedido explícito do Cardápio Digital)
DO $$
DECLARE
  v_account_id uuid := gen_random_uuid();
  v_client_id uuid;
  v_staff uuid;
BEGIN
  SELECT id INTO v_staff FROM agency_staff WHERE is_active LIMIT 1;
  INSERT INTO accounts (id, name, slug) VALUES (v_account_id, 'Conta Teste Cardapio Disable', 'teste-cardapio-disable-'||v_account_id);
  INSERT INTO agency_clients (id, name, status, account_id, cardapio_responsible_id, has_marketplace_management)
  VALUES (gen_random_uuid(), 'Cliente Teste Cardapio Disable', 'ativo', v_account_id, v_staff, true)
  RETURNING id INTO v_client_id;
  PERFORM ensure_cardapio_setup(v_account_id);

  UPDATE agency_clients SET has_marketplace_management = false WHERE id = v_client_id;

  PERFORM 1 FROM agency_task_series WHERE account_id = v_account_id AND area='cardapio_digital' AND active;
  IF FOUND THEN RAISE NOTICE 'FALHOU (8): série ainda ativa'; ELSE RAISE NOTICE 'OK (8a) séries desativadas'; END IF;

  PERFORM 1 FROM agency_tasks WHERE account_id = v_account_id AND area='cardapio_digital' AND status <> 'concluido' AND archived;
  IF FOUND THEN RAISE NOTICE 'FALHOU (8): cards foram arquivados (não deveriam)'; ELSE RAISE NOTICE 'OK (8b) cards abertos continuam sem arquivar'; END IF;
END $$;

ROLLBACK;
