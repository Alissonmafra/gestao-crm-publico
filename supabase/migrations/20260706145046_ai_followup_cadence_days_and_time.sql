-- Cadência de follow-up: trocar unidade de "horas depois" para "dias depois"
-- e permitir escolher um horário específico por passo (opcional).

ALTER TABLE public.ai_followup_cadence_steps RENAME COLUMN delay_hours TO delay_days;

-- Valores existentes estavam em horas; converte para dias (arredondando para cima)
UPDATE public.ai_followup_cadence_steps
SET delay_days = GREATEST(0, CEIL(delay_days / 24.0))::int;

ALTER TABLE public.ai_followup_cadence_steps ALTER COLUMN delay_days SET DEFAULT 0;

ALTER TABLE public.ai_followup_cadence_steps ADD COLUMN preferred_time time;

COMMENT ON COLUMN public.ai_followup_cadence_steps.preferred_time IS
  'Horário específico para disparar este passo. Se nulo, usa o horário comercial da conta (ai_followup_account_settings) como referência.';
