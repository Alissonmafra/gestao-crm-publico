-- Mesmo mecanismo do Cardápio Digital (ensure_cardapio_setup), generalizado pros
-- setores gerais: aplica o Onboarding compartilhado (filtrando por required_service_field)
-- + as séries recorrentes com responsável resolvível por papel (Tráfego Pago semanal,
-- GMN mensal) na hora que o cliente é salvo, em vez de depender de alguém clicar
-- "Aplicar Modelo" manualmente. Os modelos sem default_assigned_role (Relatorio mensal,
-- Programa de indicação, Rotina Mensal de Check-in, Solicitar NPS) continuam manuais —
-- não têm responsável resolvível automaticamente.
CREATE OR REPLACE FUNCTION public.ensure_client_task_setup(p_account_id uuid, p_retroactive boolean DEFAULT false)
 RETURNS TABLE(onboarding_created integer, series_created integer, tasks_generated integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_client agency_clients%ROWTYPE;
  v_onboarding_tmpl uuid;
  v_onb_created integer := 0;
  v_series_created integer := 0;
  v_generated integer := 0;
  v_item record;
  v_series_id uuid;
  v_end date;
  ROLE_COLUMN jsonb := '{"sm":"sm_responsible_id","vm":"vm_responsible_id","tp":"tp_responsible_id","cs":"cs_responsible_id","pm":"pm_responsible_id","cardapio":"cardapio_responsible_id"}'::jsonb;
  v_assignee uuid;
BEGIN
  SELECT * INTO v_client FROM agency_clients WHERE account_id = p_account_id;
  IF NOT FOUND OR v_client.status = 'cancelado' THEN
    RETURN QUERY SELECT 0, 0, 0; RETURN;
  END IF;

  v_end := CASE WHEN v_client.end_date > CURRENT_DATE THEN v_client.end_date ELSE (CURRENT_DATE + INTERVAL '12 months')::date END;

  -- ---- 1) Onboarding (uma vez só, item por item conforme o serviço do cliente) ----
  SELECT id INTO v_onboarding_tmpl FROM agency_task_templates WHERE name = 'Onboarding';
  IF v_onboarding_tmpl IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM agency_tasks WHERE account_id = p_account_id AND template_id = v_onboarding_tmpl
  ) THEN
    FOR v_item IN
      SELECT * FROM agency_task_template_items
      WHERE template_id = v_onboarding_tmpl
        AND (required_service_field IS NULL OR
             (CASE required_service_field
                WHEN 'has_social_media' THEN v_client.has_social_media
                WHEN 'has_traffic_paid' THEN v_client.has_traffic_paid
                WHEN 'has_google_meu_negocio' THEN v_client.has_google_meu_negocio
                ELSE true
              END))
      ORDER BY order_index
    LOOP
      v_assignee := NULL;
      IF v_item.default_assigned_role IS NOT NULL AND ROLE_COLUMN ? v_item.default_assigned_role THEN
        EXECUTE format('SELECT ($1).%I', ROLE_COLUMN->>v_item.default_assigned_role) INTO v_assignee USING v_client;
      END IF;

      INSERT INTO agency_tasks (
        title, account_id, assigned_to_staff_id, responsible_role, area, priority, status,
        start_date, due_date, recurrence, template_id, template_item_id, created_by
      ) VALUES (
        v_item.title, p_account_id, v_assignee, v_item.default_assigned_role, v_item.area, v_item.priority,
        (CASE WHEN p_retroactive THEN 'em_revisao' ELSE 'a_fazer' END)::task_status,
        CURRENT_DATE, CURRENT_DATE + v_item.due_offset_days, 'unica', v_onboarding_tmpl, v_item.id, auth.uid()
      );
      v_onb_created := v_onb_created + 1;
    END LOOP;
  END IF;

  -- ---- 2) Séries recorrentes com responsável resolvível por papel ----
  FOR v_item IN
    SELECT it.* FROM agency_task_template_items it
    JOIN agency_task_templates t ON t.id = it.template_id
    WHERE t.is_active
      AND it.default_assigned_role IS NOT NULL
      AND t.name IN ('Tráfego Pago - Otimização Semanal', 'Otimização mensal - Google meu negócio')
      AND (
        (t.name = 'Tráfego Pago - Otimização Semanal' AND v_client.has_traffic_paid)
        OR (t.name = 'Otimização mensal - Google meu negócio' AND v_client.has_google_meu_negocio)
      )
  LOOP
    IF NOT EXISTS (SELECT 1 FROM agency_task_series WHERE account_id = p_account_id AND template_item_id = v_item.id) THEN
      v_assignee := NULL;
      IF ROLE_COLUMN ? v_item.default_assigned_role THEN
        EXECUTE format('SELECT ($1).%I', ROLE_COLUMN->>v_item.default_assigned_role) INTO v_assignee USING v_client;
      END IF;

      INSERT INTO agency_task_series (
        account_id, title, area, priority, recurrence_type, weekdays, business_days_only,
        start_date, end_date, end_source, active, assigned_to_staff_id, responsible_role, auto_distribute,
        template_id, template_item_id
      ) VALUES (
        p_account_id, v_item.title, v_item.area, v_item.priority, v_item.recurrence, v_item.weekdays, COALESCE(v_item.business_days_only, false),
        CURRENT_DATE, v_end, 'manual', true, v_assignee, v_item.default_assigned_role, COALESCE(v_item.auto_distribute, false),
        v_item.template_id, v_item.id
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
$function$;
