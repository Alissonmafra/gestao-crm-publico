-- Algumas tarefas que saem de reuniões (ex: "manter acesso ao CRM",
-- "compartilhar acessos de mídia") são pendências do PRÓPRIO CLIENTE, não da
-- equipe — mesmo padrão já usado em client_action_plan_items
-- (client_responsible/responsible_type), agora também em agency_tasks.
ALTER TABLE public.agency_tasks
  ADD COLUMN IF NOT EXISTS client_responsible boolean NOT NULL DEFAULT false;
