-- Adicionar campos para controle de mensagens não lidas na tabela leads
ALTER TABLE public.leads
ADD COLUMN IF NOT EXISTS has_unread_message boolean DEFAULT false,
ADD COLUMN IF NOT EXISTS last_message_preview text;

-- Adicionar campo de conteúdo da mensagem na tabela lead_interactions
ALTER TABLE public.lead_interactions
ADD COLUMN IF NOT EXISTS message text;