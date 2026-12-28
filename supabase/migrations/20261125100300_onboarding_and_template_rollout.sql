-- Dados: completa o papel responsável (default_assigned_role) dos itens de Onboarding
-- já existentes, adiciona os itens que faltavam (Gerente de Projetos, Cardápio Digital,
-- acessos Food no CS), cria o modelo único "Tráfego Pago - Otimização Semanal" com dia
-- automático, e esconde da tela de aplicar modelo os 5+5 modelos substituídos por
-- mecanismos automáticos (sem apagar — 77+31 séries já ativas continuam existindo).

-- ---- Onboarding: papel por item, seguindo a divisão de papéis do pedido original ----
UPDATE agency_task_template_items it SET default_assigned_role = v.role
FROM (VALUES
  ('Criar grupo do Whatsapp', 'cs'),
  ('Criar drive do cliente', 'cs'),
  ('Formulário de cadastro do cliente', 'cs'),
  ('Desenhar Escopo do Cliente - Social Media', 'sm'),
  ('Desenhar ICP do Cliente - Social Media', 'sm'),
  ('Desenhar Persona do Cliente - Social Media', 'sm'),
  ('Coletar referências de anuncios e criativos', 'tp'),
  ('Ajustar Bio do Instagram', 'sm'),
  ('Desenhar calendario de conteudos', 'sm'),
  ('Contrato do clientes ', 'pm'),
  ('Cadastrar cliente conta azul ou Asaas', 'pm'),
  ('Cadastrar cliente CRM', 'pm'),
  ('Criar Tarefas e responsaveis ', 'pm'),
  ('Criar/Otimizar GMN', 'tp'),
  ('Pegar Acessos da BM', 'cs'),
  ('Criar conta de anuncios', 'tp'),
  ('Criar publicos da conta de anuncio', 'tp'),
  ('Traqueamento no GTM', 'tp'),
  ('Campanhas On going', 'tp'),
  ('Emitir Boletos', 'pm'),
  ('Enviar contrato para assinatura', 'pm'),
  ('Solicitar Logo e Paleta de cores', 'sm'),
  ('Solicitar NPS de Onboarding', 'cs'),
  ('Enviar documento do programa de indicação', 'cs')
) AS v(title, role)
WHERE it.title = v.title
  AND it.template_id = (SELECT id FROM agency_task_templates WHERE name = 'Onboarding');

-- ---- Onboarding: itens novos (Gerente de Projetos, Cardápio Digital condicional, CS Food condicional) ----
INSERT INTO agency_task_template_items (template_id, title, area, priority, default_assigned_role, due_offset_days, recurrence, order_index, is_food_only)
SELECT t.id, v.title, v.area::task_area, 'media', v.role, v.due_offset, 'unica', v.order_index, v.is_food
FROM (VALUES
  -- Gerente de Projetos (o resto da lista já existe no template, só faltava marcar o papel)
  -- CS — acesso ao Google Meu Negócio (faltava, "Pegar acessos da BM" já existia)
  ('Pegar acesso do Google Meu Negócio', 'cs_social_selling', 'cs', 5, 24, false),
  -- Cardápio Digital — só clientes Food, feito em food.example.com
  ('Onboarding de custos fixos e variáveis', 'cardapio_digital', 'cardapio', 5, 25, true),
  ('Cardápio do salão', 'cardapio_digital', 'cardapio', 7, 26, true),
  ('Agendar reunião de consultoria de precificação', 'cardapio_digital', 'cardapio', 7, 27, true),
  ('Criar linkbio de food', 'cardapio_digital', 'cardapio', 7, 28, true),
  ('Criar sistema de reservas', 'cardapio_digital', 'cardapio', 10, 29, true),
  ('Criar sistema de avaliação', 'cardapio_digital', 'cardapio', 10, 30, true),
  ('Criar sistema de Wi-Fi', 'cardapio_digital', 'cardapio', 10, 31, true),
  -- CS — acessos específicos de cliente Food
  ('Pegar acesso do iFood', 'cs_social_selling', 'cs', 7, 32, true),
  ('Pegar acesso do 99Food', 'cs_social_selling', 'cs', 7, 33, true),
  ('Pegar acesso do Keeta', 'cs_social_selling', 'cs', 7, 34, true),
  ('Pegar acesso do cardápio digital próprio', 'cs_social_selling', 'cs', 7, 35, true)
) AS v(title, area, role, due_offset, order_index, is_food)
JOIN agency_task_templates t ON t.name = 'Onboarding'
WHERE NOT EXISTS (
  SELECT 1 FROM agency_task_template_items ex WHERE ex.template_id = t.id AND ex.title = v.title
);

-- ---- Tráfego Pago: um único modelo com dia automático (substitui a escolha manual de
-- 5 variações por dia), reaproveitando os mesmos 3 itens que cada variação já embutia ----
INSERT INTO agency_task_templates (name, description, is_onboarding)
SELECT 'Tráfego Pago - Otimização Semanal', 'Otimização diária (seg-sex) + otimização semanal (dia automático, balanceado por gestor) + relatório mensal.', false
WHERE NOT EXISTS (SELECT 1 FROM agency_task_templates WHERE name = 'Tráfego Pago - Otimização Semanal');

INSERT INTO agency_task_template_items (template_id, title, area, priority, default_assigned_role, recurrence, weekdays, business_days_only, order_index, auto_distribute)
SELECT t.id, v.title, 'trafego_pago'::task_area, 'media', 'tp', v.recurrence::task_recurrence, v.weekdays, v.business_days_only, v.order_index, v.auto_distribute
FROM (VALUES
  ('Tráfego Pago - Otimização Diaria', 'semanal', ARRAY[1,2,3,4,5], false, 0, false),
  ('Tráfego Pago - Otimização Semanal', 'semanal', NULL::integer[], false, 1, true),
  ('Tráfego Pago - Relatorio Mensal', 'mensal', ARRAY[1], false, 2, false)
) AS v(title, recurrence, weekdays, business_days_only, order_index, auto_distribute)
JOIN agency_task_templates t ON t.name = 'Tráfego Pago - Otimização Semanal'
WHERE NOT EXISTS (SELECT 1 FROM agency_task_template_items ex WHERE ex.template_id = t.id);

-- ---- GMN: o item mensal já existente passa a ter dia automático também — diferente do
-- Tráfego Pago (5 modelos antigos preservados), aqui só existe 1 template, então as 41
-- séries já ativas precisam virar auto_distribute também, não só as aplicadas daqui pra
-- frente (senão a GMN continuaria no dia fixo até o fim do contrato de cada cliente). ----
UPDATE agency_task_template_items it
   SET auto_distribute = true, default_assigned_role = 'tp', weekdays = NULL
 WHERE it.template_id = (SELECT id FROM agency_task_templates WHERE name = 'Otimização mensal - Google meu negócio');

UPDATE agency_task_series s
   SET auto_distribute = true, responsible_role = 'tp', weekdays = NULL
 WHERE s.active
   AND s.template_id = (SELECT id FROM agency_task_templates WHERE name = 'Otimização mensal - Google meu negócio');

-- ---- Esconde da tela de aplicar modelo os templates substituídos por mecanismos
-- automáticos — não apaga (séries já ativas continuam referenciando o template_id) ----
UPDATE agency_task_templates
   SET is_active = false
 WHERE name IN (
   'Tráfego Pago - Otimização Semanal - Segunda',
   'Tráfego Pago - Otimização Semanal - Terça',
   'Tráfego Pago - Otimização Semanal - Quarta',
   'Tráfego Pago - Otimização Semanal - Quinta',
   'Tráfego Pago - Otimização Semanal - Sexta',
   'Social Media - Segunda e Quarta',
   'Social Media - Terça e Quinta',
   'Social Media - Quarta e sexta',
   'Social Media - Segunda , quarta e sexta',
   'Social Media - 1 post Semanal'
 );

-- ---- Desliga as séries de Social Media genéricas já ativas: a partir do deploy, os
-- cards de Social Media/Video Maker nascem automaticamente do Calendário de Conteúdo
-- (ver sync_social_post_task) — decisão já confirmada com o Alisson. ----
UPDATE agency_task_series s
   SET active = false
 WHERE s.active
   AND s.template_id IN (SELECT id FROM agency_task_templates WHERE name ILIKE 'Social Media - %');
