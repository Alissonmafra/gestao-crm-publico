-- Permite restringir um template de cadência a etapas específicas do funil.
-- NULL ou array vazio = elegível para leads de qualquer etapa.
ALTER TABLE public.ai_followup_cadence_templates
ADD COLUMN eligible_stage_ids uuid[];

COMMENT ON COLUMN public.ai_followup_cadence_templates.eligible_stage_ids IS
  'IDs de pipeline_stages em que este template pode ser aplicado. NULL/vazio = qualquer etapa.';
