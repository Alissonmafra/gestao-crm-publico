-- Persiste o código de teste do Meta (Testar Eventos) por conta, para não se
-- perder ao sair e voltar na tela de configuração.
ALTER TABLE public.ad_conversion_account_settings
ADD COLUMN meta_test_event_code text;
