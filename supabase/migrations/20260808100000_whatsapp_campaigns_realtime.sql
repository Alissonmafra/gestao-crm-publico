-- Habilita Realtime nas tabelas de campanhas de WhatsApp, pra tela
-- "Campanhas de WhatsApp" atualizar sozinha (contadores + lista de
-- destinatários) conforme o disparo acontece, mesmo vindo de outra aba
-- ou do cron automático.
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_campaigns;
ALTER PUBLICATION supabase_realtime ADD TABLE public.whatsapp_campaign_recipients;
