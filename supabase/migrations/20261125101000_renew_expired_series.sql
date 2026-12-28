-- Limpeza de dados: várias séries recorrentes de clientes ativos (Tráfego Pago e CS)
-- tinham "Recorrência até" (end_date) já vencida, ou estavam inativas por outro motivo
-- — isso é anterior à mudança da geração semanal, só ficou visível agora porque o
-- sistema parou de gerar silenciosamente até 180 dias à frente. Renova (estende a data
-- e reativa) quem já tinha série; aplica os modelos padrão do zero em quem nunca teve
-- nenhuma série de Tráfego/CS. Nova data = fim do contrato do cliente (se no futuro) ou
-- hoje + 12 meses. "Sua Agência" (conta interna da agência) é excluída do CS novo. Já
-- aplicado em produção (135 séries renovadas + 14 clientes com série nova).

-- ---- Renova séries existentes vencidas/inativas ----
UPDATE agency_task_series s
   SET end_date = CASE WHEN c.end_date > CURRENT_DATE THEN c.end_date ELSE (CURRENT_DATE + INTERVAL '12 months')::date END,
       active = true,
       last_generated_until = (date_trunc('week', CURRENT_DATE) - INTERVAL '1 day')::date
  FROM agency_clients c
 WHERE c.account_id = s.account_id
   AND c.status = 'ativo'
   AND s.area IN ('trafego_pago','cs_social_selling')
   AND (s.area <> 'trafego_pago' OR c.has_traffic_paid)
   AND (s.end_date < CURRENT_DATE OR NOT s.active);

SELECT run_weekly_task_generation();

-- ---- Cria do zero pra quem nunca teve nenhuma série (Tráfego Pago e CS) ----
DO $$
DECLARE
  v_client record;
  v_item record;
  v_end date;
  v_start date;
  v_series_id uuid;
  v_month_start date;
BEGIN
  v_month_start := CASE WHEN EXTRACT(DAY FROM CURRENT_DATE) = 1 THEN CURRENT_DATE ELSE (date_trunc('month', CURRENT_DATE) + INTERVAL '1 month')::date END;

  FOR v_client IN
    SELECT c.account_id, c.end_date, c.tp_responsible_id
    FROM agency_clients c
    WHERE c.status='ativo' AND c.has_traffic_paid
      AND NOT EXISTS (SELECT 1 FROM agency_task_series s WHERE s.account_id=c.account_id AND s.area='trafego_pago')
  LOOP
    v_end := CASE WHEN v_client.end_date > CURRENT_DATE THEN v_client.end_date ELSE (CURRENT_DATE + INTERVAL '12 months')::date END;
    FOR v_item IN SELECT * FROM agency_task_template_items WHERE template_id = (SELECT id FROM agency_task_templates WHERE name = 'Tráfego Pago - Otimização Semanal')
    LOOP
      v_start := CASE WHEN v_item.recurrence = 'mensal' THEN v_month_start ELSE CURRENT_DATE END;
      INSERT INTO agency_task_series (id, account_id, title, area, priority, recurrence_type, weekdays, business_days_only, start_date, end_date, end_source, active, responsible_role, auto_distribute, template_id, template_item_id)
      VALUES (gen_random_uuid(), v_client.account_id, v_item.title, v_item.area, v_item.priority, v_item.recurrence, v_item.weekdays, COALESCE(v_item.business_days_only,false), v_start, v_end, 'manual', true, 'tp', v_item.auto_distribute, v_item.template_id, v_item.id)
      RETURNING id INTO v_series_id;
      IF NOT v_item.auto_distribute THEN
        PERFORM generate_series_occurrences(v_series_id);
      END IF;
    END LOOP;
  END LOOP;

  FOR v_client IN
    SELECT c.account_id, c.end_date, c.cs_responsible_id
    FROM agency_clients c
    WHERE c.status='ativo' AND c.name <> 'Sua Agência'
      AND NOT EXISTS (SELECT 1 FROM agency_task_series s WHERE s.account_id=c.account_id AND s.area='cs_social_selling')
  LOOP
    v_end := CASE WHEN v_client.end_date > CURRENT_DATE THEN v_client.end_date ELSE (CURRENT_DATE + INTERVAL '12 months')::date END;
    FOR v_item IN SELECT i.* FROM agency_task_template_items i JOIN agency_task_templates t ON t.id=i.template_id WHERE t.name IN ('Solicitar NPS','Rotina Mensal de Check-in','Programa de indicação')
    LOOP
      v_start := v_month_start;
      INSERT INTO agency_task_series (id, account_id, title, area, priority, recurrence_type, weekdays, business_days_only, start_date, end_date, end_source, active, responsible_role, auto_distribute, template_id, template_item_id)
      VALUES (gen_random_uuid(), v_client.account_id, v_item.title, v_item.area, v_item.priority, v_item.recurrence, v_item.weekdays, false, v_start, v_end, 'manual', true, 'cs', false, v_item.template_id, v_item.id)
      RETURNING id INTO v_series_id;
      PERFORM generate_series_occurrences(v_series_id);
    END LOOP;
  END LOOP;
END $$;
