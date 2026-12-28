-- Remoção completa das telas "Agente Comercial (IA)", "Conversão de Anúncios" e
-- "Formulários de Leads" do painel admin do minha-gestao — essas funcionalidades
-- já existem (e são usadas) no outro CRM (outro-sistema-interno) que a agência também opera.
--
-- "WhatsApp CRM (Leads)" fica de fora desta migration: não tem nenhuma tabela/
-- função exclusiva — só gerencia a tabela whatsapp_instances, que é compartilhada
-- com Agente de Tarefas (WA), Relacionamento com Cliente, chat/notificações de
-- tarefa e o botão "Agente WA" do Kanban. Só a tela/rota do admin foi removida
-- no frontend, a infraestrutura de números continua intacta.

-- 1) Agente Comercial (IA) — cadência de follow-up automático via WhatsApp/email.
-- Trigger que parava a cadência quando o lead mudava de etapa no Kanban.
DROP TRIGGER IF EXISTS trg_stop_cadence_on_stage_change ON public.leads;
DROP FUNCTION IF EXISTS public.stop_cadence_on_stage_change();

DROP TABLE IF EXISTS public.lead_followup_enrollment_steps CASCADE;
DROP TABLE IF EXISTS public.lead_followup_enrollments CASCADE;
DROP TABLE IF EXISTS public.lead_followup_email_queue CASCADE;
DROP TABLE IF EXISTS public.ai_followup_cadence_steps CASCADE;
DROP TABLE IF EXISTS public.ai_followup_cadence_templates CASCADE;
DROP TABLE IF EXISTS public.ai_followup_account_settings CASCADE;

-- 2) Conversão de Anúncios — pixel Meta/GA4/Google Ads por conta.
-- Triggers que enfileiravam um evento a cada lead criado e a cada lead "Ganho".
DROP TRIGGER IF EXISTS trg_queue_ad_conversion_on_lead_created ON public.leads;
DROP TRIGGER IF EXISTS trg_queue_ad_conversion_on_won ON public.leads;
DROP FUNCTION IF EXISTS public.queue_ad_conversion_on_lead_created();
DROP FUNCTION IF EXISTS public.queue_ad_conversion_on_won();

DROP TABLE IF EXISTS public.ad_conversion_events CASCADE;
DROP TABLE IF EXISTS public.ad_conversion_account_settings CASCADE;

-- 3) Formulários de Leads — webhooks de captação (sem triggers associados).
DROP TABLE IF EXISTS public.lead_capture_webhooks CASCADE;

-- 4) Cron jobs exclusivos dessas 3 features.
-- whatsapp-queue-worker-tick NÃO entra aqui: é compartilhado (chat/tarefas/avisos).
DO $$
BEGIN
  PERFORM cron.unschedule(jobid)
  FROM cron.job
  WHERE jobname IN (
    'lead-followup-scheduler-tick',
    'lead-followup-email-worker-tick',
    'ad-conversion-worker-tick'
  );
END $$;
