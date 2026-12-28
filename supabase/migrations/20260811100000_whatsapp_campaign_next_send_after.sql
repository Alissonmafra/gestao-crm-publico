-- Guarda o próximo horário permitido de envio da campanha, pra pacing
-- baseado em timestamp em vez de um sleep bloqueado dentro da edge
-- function (que estoura o tempo máximo de execução em campanhas com
-- intervalo longo, ex.: 240-300s, e a function é encerrada à força pela
-- plataforma antes de terminar).
ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS next_send_after timestamptz;
