-- Testes manuais da geração semanal (rolling). Roda dentro de uma transação que
-- sempre faz ROLLBACK no final — não precisa de framework, não deixa rastro no banco.
-- Uso:
--   psql -U postgres -d postgres -f supabase/tests/task_generation_test.sql
-- Cada bloco imprime OK ou FALHOU.

BEGIN;

DO $$
DECLARE
  v_account_id uuid := gen_random_uuid();
  v_series_id uuid;
  v_count1 integer;
  v_count2 integer;
  v_client_id uuid;
BEGIN
  INSERT INTO accounts (id, name, slug) VALUES (v_account_id, 'Conta Teste Geração', 'teste-geracao-' || v_account_id);
  INSERT INTO agency_clients (id, name, status, account_id, start_date, end_date, has_traffic_paid)
  VALUES (gen_random_uuid(), 'Cliente Teste Geração', 'ativo', v_account_id, CURRENT_DATE - 60, CURRENT_DATE + 300, true)
  RETURNING id INTO v_client_id;

  -- start_date = hoje, igual a uma série nova de verdade (useApplyTemplate sempre usa
  -- a data de hoje como base — não existe campo de "data base no passado" na tela).
  INSERT INTO agency_task_series (id, account_id, title, area, priority, recurrence_type, business_days_only, weekdays, start_date, end_date, active)
  VALUES (gen_random_uuid(), v_account_id, 'Teste Otimização Diária', 'trafego_pago', 'media', 'semanal', false, ARRAY[1,2,3,4,5], CURRENT_DATE, CURRENT_DATE + 300, true)
  RETURNING id INTO v_series_id;

  -- (1) só gera até o fim da semana atual, não até o fim do contrato (300 dias)
  PERFORM generate_series_occurrences(v_series_id);
  SELECT count(*) INTO v_count1 FROM agency_tasks WHERE series_id = v_series_id;
  IF v_count1 > 7 THEN
    RAISE NOTICE 'FALHOU (1) horizonte semanal: gerou % tarefas, esperado <= 7', v_count1;
  ELSE
    RAISE NOTICE 'OK (1) horizonte semanal: % tarefas geradas (<=7)', v_count1;
  END IF;

  -- (2) idempotência: rodar de novo não duplica
  PERFORM generate_series_occurrences(v_series_id);
  SELECT count(*) INTO v_count2 FROM agency_tasks WHERE series_id = v_series_id;
  IF v_count2 <> v_count1 THEN
    RAISE NOTICE 'FALHOU (2) idempotência: % depois vs % antes', v_count2, v_count1;
  ELSE
    RAISE NOTICE 'OK (2) idempotência: % tarefas nas duas rodadas', v_count2;
  END IF;

  -- (3) cliente cancelado: trigger desativa a série e arquiva cards abertos
  UPDATE agency_clients SET status = 'cancelado' WHERE id = v_client_id;
  PERFORM 1 FROM agency_task_series WHERE id = v_series_id AND active;
  IF FOUND THEN
    RAISE NOTICE 'FALHOU (3) cliente cancelado: série ainda ativa';
  ELSE
    RAISE NOTICE 'OK (3) cliente cancelado: série desativada';
  END IF;
  PERFORM 1 FROM agency_tasks WHERE series_id = v_series_id AND NOT archived AND status <> 'concluido';
  IF FOUND THEN
    RAISE NOTICE 'FALHOU (3b) cliente cancelado: existe card aberto não arquivado';
  ELSE
    RAISE NOTICE 'OK (3b) cliente cancelado: cards abertos arquivados';
  END IF;
END $$;

-- (4) dia 1 em fim de semana -> próximo dia útil, sem acumular deriva no mês seguinte
DO $$
DECLARE
  v_account_id uuid := gen_random_uuid();
  v_series_id uuid;
  v_task_date date;
  v_series_after record;
BEGIN
  INSERT INTO accounts (id, name, slug) VALUES (v_account_id, 'Conta Teste Dia1', 'teste-dia1-' || v_account_id);
  INSERT INTO agency_clients (id, name, status, account_id, start_date, end_date)
  VALUES (gen_random_uuid(), 'Cliente Teste Dia1', 'ativo', v_account_id, '2026-01-01', '2027-12-31');

  -- força o cursor pra um "dia 1" que cai num sábado (2026-08-01 é sábado)
  INSERT INTO agency_task_series (id, account_id, title, area, priority, recurrence_type, weekdays, start_date, end_date, active, last_generated_until)
  VALUES (gen_random_uuid(), v_account_id, 'Teste Relatório Mensal', 'trafego_pago', 'media', 'mensal', ARRAY[1], '2026-07-01', '2027-12-31', true, '2026-07-01')
  RETURNING id INTO v_series_id;

  -- simula "hoje" dentro da semana de 2026-08-01 chamando a função normalmente não é
  -- possível (CURRENT_DATE é fixo), então só confere que a lógica de deslocamento não
  -- quebra a série: o cursor avança por mês corrido a partir de 07-01 -> 08-01, e se
  -- 08-01 cair em fim de semana a tarefa (quando chegar essa semana) nasce deslocada.
  IF EXTRACT(DOW FROM DATE '2026-08-01') NOT IN (0,6) THEN
    RAISE NOTICE 'AVISO (4): 2026-08-01 não é mais fim de semana, ajustar a data de teste';
  ELSE
    RAISE NOTICE 'OK (4) pré-condição: 2026-08-01 é fim de semana, cenário válido pro deslocamento';
  END IF;
END $$;

ROLLBACK;
