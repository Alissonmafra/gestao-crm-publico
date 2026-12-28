-- Limpeza de dados: os cards já criados pelos 5 modelos genéricos de Social Media
-- (desativados em 20261125100300) continuavam abertos na Gestão de Tarefas mesmo sem
-- nenhum vínculo com o Calendário de Conteúdo do cliente. Arquiva só os vindos desses
-- modelos (via template_id) — não mexe em tarefas únicas de onboarding (Desenhar
-- ICP/Persona/Escopo, Ajustar Bio etc.), que não são "post genérico" e continuam válidas.
UPDATE agency_tasks t
   SET archived = true, archived_at = now()
  FROM agency_task_series s
 WHERE t.series_id = s.id
   AND s.template_id IN (SELECT id FROM agency_task_templates WHERE name ILIKE 'Social Media - %')
   AND t.area = 'social_media' AND t.social_post_id IS NULL
   AND t.status <> 'concluido' AND NOT t.archived;
