-- Alerta de demora de resposta da equipe nos grupos de WhatsApp dos clientes
-- (tela "Relacionamento com o Cliente"). Roda a cada poucos minutos (ver cron
-- client-relationship-response-watch-5min): se a última mensagem de um grupo
-- monitorado for do cliente (não de alguém da equipe) e já estiver sem
-- resposta há mais tempo que o limite configurado, avisa no grupo interno.

-- Configuração única (toda a agência compartilha o mesmo grupo de alerta).
CREATE TABLE public.client_relationship_alert_settings (
  id boolean PRIMARY KEY DEFAULT true,
  CHECK (id),
  instance_name text,
  alert_group_jid text,
  alert_group_name text,
  response_sla_minutes int NOT NULL DEFAULT 60,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.client_relationship_alert_settings (id) VALUES (true);

CREATE TRIGGER trg_client_relationship_alert_settings_updated_at
BEFORE UPDATE ON public.client_relationship_alert_settings
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE public.client_relationship_alert_settings ENABLE ROW LEVEL SECURITY;
GRANT ALL ON public.client_relationship_alert_settings TO service_role;

CREATE POLICY "Agencia gerencia alerta de resposta"
ON public.client_relationship_alert_settings FOR ALL TO authenticated
USING (public.is_agency_member())
WITH CHECK (public.is_agency_member());

-- Dedup: evita re-avisar pra mesma mensagem pendente a cada execução do cron.
-- Limpa sozinho quando a equipe responde (a próxima mensagem pendente, se
-- houver, tem um id diferente).
ALTER TABLE public.client_relationship_settings
  ADD COLUMN IF NOT EXISTS last_response_alert_message_id uuid,
  ADD COLUMN IF NOT EXISTS last_response_alert_at timestamptz;
