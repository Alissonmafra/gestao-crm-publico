-- Generaliza o filtro "is_food_only" (usado só pro Cardápio) pra qualquer serviço:
-- um item de modelo pode exigir que uma coluna booleana do cliente esteja marcada
-- (ex.: 'has_social_media', 'has_traffic_paid', 'has_google_meu_negocio') pra ser
-- aplicado. NULL = sempre aplica (comportamento atual, sem mudança pros itens que
-- já existem e não setarem essa coluna).
ALTER TABLE agency_task_template_items
  ADD COLUMN IF NOT EXISTS required_service_field text;

-- Classifica os 25 itens do modelo compartilhado "Onboarding": os de Social Media e
-- Tráfego Pago só fazem sentido se o cliente tiver aquele serviço marcado; os de
-- GMN (dentro do item de CS "Pegar acesso do Google Meu Negócio") idem. O resto
-- (administrativo/comercial/CS genérico) continua sempre aplicando.
UPDATE agency_task_template_items
SET required_service_field = 'has_social_media'
WHERE template_id = (SELECT id FROM agency_task_templates WHERE name = 'Onboarding')
  AND title IN (
    'Desenhar Escopo do Cliente - Social Media',
    'Desenhar ICP do Cliente - Social Media',
    'Desenhar Persona do Cliente - Social Media',
    'Ajustar Bio do Instagram',
    'Desenhar calendario de conteudos',
    'Solicitar Logo e Paleta de cores'
  );

UPDATE agency_task_template_items
SET required_service_field = 'has_traffic_paid'
WHERE template_id = (SELECT id FROM agency_task_templates WHERE name = 'Onboarding')
  AND title IN (
    'Coletar referências de anuncios e criativos',
    'Criar conta de anuncios',
    'Criar publicos da conta de anuncio',
    'Traqueamento no GTM',
    'Campanhas On going'
  );

-- GMN fica a cargo do gestor de tráfego (confirmado 25/11), mas a elegibilidade do
-- item de onboarding é sobre o cliente TER o serviço de GMN, não sobre ter Tráfego Pago.
UPDATE agency_task_template_items
SET required_service_field = 'has_google_meu_negocio'
WHERE template_id = (SELECT id FROM agency_task_templates WHERE name = 'Onboarding')
  AND title IN ('Criar/Otimizar GMN', 'Pegar acesso do Google Meu Negócio');
