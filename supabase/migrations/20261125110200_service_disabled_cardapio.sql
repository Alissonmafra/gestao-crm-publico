-- Generaliza sync_service_disabled_tasks pro Cardápio Digital — com uma diferença
-- deliberada dos outros setores: só desativa as séries (para a geração futura), NÃO
-- arquiva os cards já abertos (pedido explícito: "não apague os que já estão abertos").
-- Elegibilidade = has_marketplace_management OR has_own_menu_management, então só para
-- quando os DOIS ficam desmarcados.
CREATE OR REPLACE FUNCTION public.sync_service_disabled_tasks()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_gmn_template_ids uuid[];
BEGIN
  IF NEW.account_id IS NULL THEN RETURN NEW; END IF;
  SELECT array_agg(id) INTO v_gmn_template_ids FROM agency_task_templates WHERE name ILIKE '%google meu neg%';

  IF NEW.has_social_media = false AND OLD.has_social_media IS DISTINCT FROM false THEN
    UPDATE agency_task_series SET active = false WHERE account_id = NEW.account_id AND area = 'social_media' AND active;
    UPDATE agency_tasks SET archived = true, archived_at = now()
     WHERE account_id = NEW.account_id AND area = 'social_media' AND status <> 'concluido' AND NOT archived;
  END IF;

  IF NEW.has_video_maker = false AND OLD.has_video_maker IS DISTINCT FROM false THEN
    UPDATE agency_task_series SET active = false WHERE account_id = NEW.account_id AND area = 'video_maker' AND active;
    UPDATE agency_tasks SET archived = true, archived_at = now()
     WHERE account_id = NEW.account_id AND area = 'video_maker' AND status <> 'concluido' AND NOT archived;
  END IF;

  IF NEW.has_traffic_paid = false AND OLD.has_traffic_paid IS DISTINCT FROM false THEN
    UPDATE agency_task_series SET active = false
     WHERE account_id = NEW.account_id AND area = 'trafego_pago' AND active
       AND (template_id IS NULL OR NOT (template_id = ANY(v_gmn_template_ids)));
    UPDATE agency_tasks SET archived = true, archived_at = now()
     WHERE account_id = NEW.account_id AND area = 'trafego_pago' AND status <> 'concluido' AND NOT archived
       AND (template_id IS NULL OR NOT (template_id = ANY(v_gmn_template_ids)));
  END IF;

  IF NEW.has_google_meu_negocio = false AND OLD.has_google_meu_negocio IS DISTINCT FROM false THEN
    UPDATE agency_task_series SET active = false
     WHERE account_id = NEW.account_id AND active AND template_id = ANY(v_gmn_template_ids);
    UPDATE agency_tasks SET archived = true, archived_at = now()
     WHERE account_id = NEW.account_id AND status <> 'concluido' AND NOT archived AND template_id = ANY(v_gmn_template_ids);
  END IF;

  -- Cardápio Digital: NÃO arquiva tarefas abertas — só para a geração futura.
  IF NOT NEW.has_marketplace_management AND NOT NEW.has_own_menu_management
     AND (COALESCE(OLD.has_marketplace_management, false) OR COALESCE(OLD.has_own_menu_management, false)) THEN
    UPDATE agency_task_series SET active = false WHERE account_id = NEW.account_id AND area = 'cardapio_digital' AND active;
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_service_disabled_tasks ON public.agency_clients;
CREATE TRIGGER trg_sync_service_disabled_tasks
  AFTER UPDATE OF has_social_media, has_video_maker, has_traffic_paid, has_google_meu_negocio,
                   has_marketplace_management, has_own_menu_management
  ON public.agency_clients
  FOR EACH ROW EXECUTE FUNCTION public.sync_service_disabled_tasks();
