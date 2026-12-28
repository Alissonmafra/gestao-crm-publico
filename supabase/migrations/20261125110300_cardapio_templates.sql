-- Remove os itens obsoletos (substituídos pelos modelos novos, mais detalhados) e cria
-- os 4 modelos do Gestor de Cardápio Digital: 3 recorrentes + onboarding dedicado.

-- monday_note também no item do modelo (já existe na série) — só assim o apply/geração
-- imediata consegue copiar o valor pra série nova sem precisar de caso especial no código.
ALTER TABLE agency_task_template_items ADD COLUMN IF NOT EXISTS monday_note text;

-- ---- Remove os 7 itens genéricos de Cardápio do Onboarding compartilhado ----
DELETE FROM agency_task_template_items
 WHERE template_id = (SELECT id FROM agency_task_templates WHERE name = 'Onboarding')
   AND default_assigned_role = 'cardapio';

-- ---- Remove os 4 itens de acesso Food do CS (agora é 1 card só, no onboarding dedicado) ----
DELETE FROM agency_task_template_items
 WHERE template_id = (SELECT id FROM agency_task_templates WHERE name = 'Onboarding')
   AND title IN ('Pegar acesso do iFood', 'Pegar acesso do 99Food', 'Pegar acesso do Keeta', 'Pegar acesso do cardápio digital próprio');

-- ---- 1) Verificação Diária de Marketplace ----
INSERT INTO agency_task_templates (name, description)
SELECT 'Cardápio – Verificação Diária de Marketplace', 'Um card por dia útil, checklist expandido por canal ativo do cliente.'
WHERE NOT EXISTS (SELECT 1 FROM agency_task_templates WHERE name = 'Cardápio – Verificação Diária de Marketplace');

INSERT INTO agency_task_template_items (template_id, title, area, priority, default_assigned_role, recurrence, weekdays, checklist_per_channel, monday_note, order_index, checklist)
SELECT t.id, 'Cardápio – Verificação Diária de Marketplace', 'cardapio_digital'::task_area, 'media', 'cardapio', 'semanal'::task_recurrence, ARRAY[1,2,3,4,5], true, 'Verificar também sábado e domingo', 0,
  '[
    {"label": "Loja online e abrindo/fechando no horário certo, sem pausas indevidas"},
    {"label": "Itens indisponíveis por engano (ruptura) e itens que deveriam estar pausados"},
    {"label": "Promoções ativas: quais geram pedido com margem e quais dão prejuízo depois de taxa + desconto. Pausar as que estão no prejuízo."},
    {"label": "Campanhas da plataforma em que a loja participa: conferir se o subsídio/cofinanciamento está sendo aplicado nos pedidos"},
    {"label": "Cupons ativos: validade, limite de uso e custo do dia"},
    {"label": "Pedidos cancelados, atrasados ou com reclamação: identificar o motivo (loja, entregador ou cliente)"},
    {"label": "Avaliações novas: responder todas e anotar reclamações recorrentes"},
    {"label": "Chamados, contestações e estornos pendentes na plataforma"},
    {"label": "Anúncios pagos da plataforma (ex.: iFood Ads), se houver: gasto do dia e pedidos gerados"}
  ]'::jsonb
FROM agency_task_templates t
WHERE t.name = 'Cardápio – Verificação Diária de Marketplace'
  AND NOT EXISTS (SELECT 1 FROM agency_task_template_items ex WHERE ex.template_id = t.id);

-- ---- 2) Otimização Semanal (dia automático, mesmo mecanismo do Tráfego Pago) ----
INSERT INTO agency_task_templates (name, description)
SELECT 'Cardápio – Otimização Semanal', 'Dia automático, balanceado pela carga do Resp. Cardápio Digital.'
WHERE NOT EXISTS (SELECT 1 FROM agency_task_templates WHERE name = 'Cardápio – Otimização Semanal');

INSERT INTO agency_task_template_items (template_id, title, area, priority, default_assigned_role, recurrence, auto_distribute, order_index, checklist)
SELECT t.id, 'Cardápio – Otimização Semanal', 'cardapio_digital'::task_area, 'alta', 'cardapio', 'semanal'::task_recurrence, true, 0,
  '[
    {"label": "Faturamento, nº de pedidos e ticket médio por canal, comparados com a semana anterior"},
    {"label": "Funil da loja: visitas → sacola → pedidos (conversão) e onde está a queda"},
    {"label": "Resultado de cada promoção e campanha: pedidos, custo e margem final. Decidir quais manter, ajustar ou encerrar."},
    {"label": "Conferência financeira: subsídios prometidos pela plataforma × valores recebidos no extrato/repasse; taxas cobradas corretamente"},
    {"label": "Curva ABC dos produtos e engenharia de cardápio (estrela, burro de carga, quebra-cabeça, cão)"},
    {"label": "Preços: algum produto precisa de ajuste por CMV, insumo ou taxa da plataforma? Atualizar também no Precifiq."},
    {"label": "Engenharia de cardápio: alguma mudança de ordem, categoria, destaque ou nome de produto?"},
    {"label": "Produtos sem venda na semana: rever foto, descrição, preço ou retirar"},
    {"label": "Combos e complementos (upsell): estão ajudando o ticket médio? Criar ou ajustar."},
    {"label": "Fotos e descrições: produtos novos ou alterados completos e otimizados para SEO local?"},
    {"label": "Tempo de preparo/entrega, raio e taxa de entrega: ajustar se houver atrasos ou pedidos perdidos por distância"},
    {"label": "Avaliações da semana: nota média e principais reclamações → ação corretiva com o cliente"},
    {"label": "Concorrentes diretos no marketplace: preços, promoções e destaques"},
    {"label": "Anúncios da plataforma: ROAS/custo por pedido. Ajustar ou pausar (nunca aumentar verba sem autorização)."},
    {"label": "Registrar no card o que foi alterado e o plano para a próxima semana"}
  ]'::jsonb
FROM agency_task_templates t
WHERE t.name = 'Cardápio – Otimização Semanal'
  AND NOT EXISTS (SELECT 1 FROM agency_task_template_items ex WHERE ex.template_id = t.id);

-- ---- 3) Relatório Mensal de Marketplace ----
INSERT INTO agency_task_templates (name, description)
SELECT 'Cardápio – Relatório Mensal de Marketplace', 'Dia 1 de cada mês, aparece na semana que contém o dia 1.'
WHERE NOT EXISTS (SELECT 1 FROM agency_task_templates WHERE name = 'Cardápio – Relatório Mensal de Marketplace');

INSERT INTO agency_task_template_items (template_id, title, area, priority, default_assigned_role, recurrence, weekdays, order_index, checklist)
SELECT t.id, 'Cardápio – Relatório Mensal de Marketplace', 'cardapio_digital'::task_area, 'media', 'cardapio', 'mensal'::task_recurrence, ARRAY[1], 0,
  '[
    {"label": "Gerar o relatório do mês anterior pelos dados da API/sistema (por canal)"},
    {"label": "Comparar com o mês anterior: faturamento, pedidos, ticket médio, conversão, nota e cancelamentos"},
    {"label": "Resumir o resultado das promoções/campanhas e os subsídios recebidos"},
    {"label": "Listar as ações feitas no mês e as prioridades do próximo mês"},
    {"label": "Enviar o relatório no grupo de WhatsApp do cliente com um resumo em texto"}
  ]'::jsonb
FROM agency_task_templates t
WHERE t.name = 'Cardápio – Relatório Mensal de Marketplace'
  AND NOT EXISTS (SELECT 1 FROM agency_task_template_items ex WHERE ex.template_id = t.id);

-- ---- 4) Onboarding – Cardápio Digital (21 itens + dependências) ----
INSERT INTO agency_task_templates (name, description, is_onboarding)
SELECT 'Onboarding – Cardápio Digital', 'Gerado uma vez quando o cliente recebe Gestão de Marketplace e/ou Cardápio Próprio.', true
WHERE NOT EXISTS (SELECT 1 FROM agency_task_templates WHERE name = 'Onboarding – Cardápio Digital');

DO $$
DECLARE
  v_tmpl_id uuid;
  v_ids uuid[] := ARRAY[]::uuid[];
  v_id uuid;
BEGIN
  SELECT id INTO v_tmpl_id FROM agency_task_templates WHERE name = 'Onboarding – Cardápio Digital';
  IF EXISTS (SELECT 1 FROM agency_task_template_items WHERE template_id = v_tmpl_id) THEN
    RETURN; -- já aplicado antes, idempotente
  END IF;

  -- insere os 21 itens em ordem e guarda os ids num array (posição = número do pedido)
  FOR v_id IN
    INSERT INTO agency_task_template_items (template_id, title, area, priority, default_assigned_role, recurrence, due_offset_days, checklist_per_channel, order_index, checklist)
    VALUES
      (v_tmpl_id, 'Pegar acessos dos marketplaces e do cardápio próprio', 'cardapio_digital', 'alta', 'cardapio', 'unica', 3, true, 0, '[{"label":"Acesso confirmado"}]'::jsonb),
      (v_tmpl_id, 'Verificar CMV', 'cardapio_digital', 'alta', 'cardapio', 'unica', 3, false, 1, '[]'::jsonb),
      (v_tmpl_id, 'Verificar precificação', 'cardapio_digital', 'alta', 'cardapio', 'unica', 3, false, 2, '[]'::jsonb),
      (v_tmpl_id, 'Levantar custos fixos e variáveis do estabelecimento', 'cardapio_digital', 'alta', 'cardapio', 'unica', 3, false, 3, '[]'::jsonb),
      (v_tmpl_id, 'Criar conta do cliente no Precifiq', 'cardapio_digital', 'media', 'cardapio', 'unica', 7, false, 4, '[]'::jsonb),
      (v_tmpl_id, 'Lançar os dados no Precifiq (CMV, custos fixos/variáveis, fichas técnicas, preços)', 'cardapio_digital', 'media', 'cardapio', 'unica', 7, false, 5, '[]'::jsonb),
      (v_tmpl_id, 'Vincular o cardápio à API para puxar os dados para o relatório', 'cardapio_digital', 'media', 'cardapio', 'unica', 7, true, 6, '[{"label":"Vinculado"}]'::jsonb),
      (v_tmpl_id, 'Implementar a engenharia de cardápio', 'cardapio_digital', 'media', 'cardapio', 'unica', 14, true, 7, '[{"label":"Implementado"}]'::jsonb),
      (v_tmpl_id, 'Criar combos focados em aumentar o ticket médio', 'cardapio_digital', 'media', 'cardapio', 'unica', 14, true, 8, '[{"label":"Criado"}]'::jsonb),
      (v_tmpl_id, 'Verificar se todos os itens têm foto', 'cardapio_digital', 'media', 'cardapio', 'unica', 14, true, 9, '[{"label":"Verificado"}]'::jsonb),
      (v_tmpl_id, 'Verificar se todos os complementos têm foto', 'cardapio_digital', 'media', 'cardapio', 'unica', 14, true, 10, '[{"label":"Verificado"}]'::jsonb),
      (v_tmpl_id, 'Verificar se todos os itens têm descrição otimizada para SEO local', 'cardapio_digital', 'media', 'cardapio', 'unica', 14, true, 11, '[{"label":"Verificado"}]'::jsonb),
      (v_tmpl_id, 'Verificar o raio de entrega', 'cardapio_digital', 'media', 'cardapio', 'unica', 14, true, 12, '[{"label":"Verificado"}]'::jsonb),
      (v_tmpl_id, 'Verificar o custo de entrega por raio', 'cardapio_digital', 'media', 'cardapio', 'unica', 14, true, 13, '[{"label":"Verificado"}]'::jsonb),
      (v_tmpl_id, 'Cadastrar o cliente no sistema de links de food', 'cardapio_digital', 'media', 'cardapio', 'unica', 21, false, 14, '[]'::jsonb),
      (v_tmpl_id, 'Criar o link para o linkbio no sistema de food', 'cardapio_digital', 'media', 'cardapio', 'unica', 21, false, 15, '[]'::jsonb),
      (v_tmpl_id, 'Criar o cardápio digital do salão', 'cardapio_digital', 'media', 'cardapio', 'unica', 21, false, 16, '[]'::jsonb),
      (v_tmpl_id, 'Criar o sistema de reservas', 'cardapio_digital', 'media', 'cardapio', 'unica', 21, false, 17, '[]'::jsonb),
      (v_tmpl_id, 'Criar o sistema de avaliação', 'cardapio_digital', 'media', 'cardapio', 'unica', 21, false, 18, '[]'::jsonb),
      (v_tmpl_id, 'Criar o sistema de Wi-Fi', 'cardapio_digital', 'media', 'cardapio', 'unica', 21, false, 19, '[]'::jsonb),
      (v_tmpl_id, 'Treinar o cliente no uso do sistema (reservas e dados do Wi-Fi)', 'cardapio_digital', 'media', 'cardapio', 'unica', 21, false, 20, '[]'::jsonb)
    RETURNING id
  LOOP
    v_ids := array_append(v_ids, v_id);
  END LOOP;

  -- dependências: 1→7 · (2,3,4)→5→6→8→9 · 15→16 · (17,18,19,20)→21
  -- (índices do array são 1-based = número do item na lista acima: 1=acessos, 7=vincular api, ...)
  INSERT INTO agency_task_template_item_dependencies (item_id, depends_on_item_id) VALUES
    (v_ids[7], v_ids[1]),
    (v_ids[5], v_ids[2]), (v_ids[5], v_ids[3]), (v_ids[5], v_ids[4]),
    (v_ids[6], v_ids[5]),
    (v_ids[8], v_ids[6]),
    (v_ids[9], v_ids[8]),
    (v_ids[16], v_ids[15]),
    (v_ids[21], v_ids[17]), (v_ids[21], v_ids[18]), (v_ids[21], v_ids[19]), (v_ids[21], v_ids[20]);
END $$;
