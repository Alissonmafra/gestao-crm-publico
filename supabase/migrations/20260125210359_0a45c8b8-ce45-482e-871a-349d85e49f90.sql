-- Adicionar campo para monitorar última atividade do webhook
ALTER TABLE public.whatsapp_instances 
ADD COLUMN IF NOT EXISTS last_webhook_at TIMESTAMP WITH TIME ZONE;

-- Comentário para documentação
COMMENT ON COLUMN public.whatsapp_instances.last_webhook_at IS 'Timestamp da última mensagem recebida via webhook';