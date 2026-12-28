-- Quando um serviço é desmarcado em Clientes Agência (Social Media, Video Maker,
-- Tráfego Pago ou Google Meu Negócio), desativa as séries daquele serviço e arquiva os
-- cards abertos/vencidos correspondentes — mesmo padrão já usado pro cliente cancelado,
-- só que por serviço em vez do cliente inteiro. GMN é tratado à parte de Tráfego Pago
-- (mesmo os dois usando area='trafego_pago') porque são checkboxes independentes.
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

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_sync_service_disabled_tasks ON public.agency_clients;
CREATE TRIGGER trg_sync_service_disabled_tasks
  AFTER UPDATE OF has_social_media, has_video_maker, has_traffic_paid, has_google_meu_negocio
  ON public.agency_clients
  FOR EACH ROW EXECUTE FUNCTION public.sync_service_disabled_tasks();

-- Limpeza de dados: clientes que já estavam com algum serviço desmarcado antes deste
-- trigger existir (mesma situação do cliente cancelado antigo) — aplica a mesma regra
-- uma vez. Já aplicado em produção (4 clientes: FlyUp Intercâmbio, Selo Designer,
-- Jubileu Seguros, Condomínio Villa Aurora).
DO $$
DECLARE v_gmn_template_ids uuid[];
BEGIN
  SELECT array_agg(id) INTO v_gmn_template_ids FROM agency_task_templates WHERE name ILIKE '%google meu neg%';

  UPDATE agency_task_series s SET active = false FROM agency_clients c
   WHERE c.account_id = s.account_id AND s.active AND (
     (NOT c.has_social_media AND s.area = 'social_media') OR
     (NOT c.has_video_maker AND s.area = 'video_maker') OR
     (NOT c.has_traffic_paid AND s.area = 'trafego_pago' AND (s.template_id IS NULL OR NOT (s.template_id = ANY(v_gmn_template_ids)))) OR
     (NOT c.has_google_meu_negocio AND s.template_id = ANY(v_gmn_template_ids))
   );

  UPDATE agency_tasks t SET archived = true, archived_at = now() FROM agency_clients c
   WHERE c.account_id = t.account_id AND t.status <> 'concluido' AND NOT t.archived AND (
     (NOT c.has_social_media AND t.area = 'social_media') OR
     (NOT c.has_video_maker AND t.area = 'video_maker') OR
     (NOT c.has_traffic_paid AND t.area = 'trafego_pago' AND (t.template_id IS NULL OR NOT (t.template_id = ANY(v_gmn_template_ids)))) OR
     (NOT c.has_google_meu_negocio AND t.template_id = ANY(v_gmn_template_ids))
   );
END $$;
