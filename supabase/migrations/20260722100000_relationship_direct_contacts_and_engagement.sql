-- Números de contato direto (particular) por cliente — alguns clientes
-- preferem falar 1:1 em vez do grupo. O agente passa a capturar essas
-- conversas também, do mesmo jeito que já faz com o grupo.
ALTER TABLE public.client_relationship_settings
  ADD COLUMN IF NOT EXISTS direct_contact_phones text[] NOT NULL DEFAULT '{}';

-- client_relationship_messages agora guarda tanto mensagens de grupo quanto
-- de contato direto — precisa de uma coluna pra distinguir na hora de exibir.
ALTER TABLE public.client_relationship_messages
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'group';

-- Sinal de engajamento/responsividade do cliente, gerado pelo resumo da IA
-- (categórico) + uma métrica objetiva calculada a partir dos horários reais
-- das mensagens (maior intervalo, em horas, entre uma mensagem da agência e
-- a próxima resposta do cliente no período analisado).
ALTER TABLE public.client_relationship_history
  ADD COLUMN IF NOT EXISTS engagement text,
  ADD COLUMN IF NOT EXISTS max_response_gap_hours numeric;
