-- Limpeza de dados: o trigger trg_sync_social_post_task só reage a eventos NOVOS em
-- social_posts. Posts que não foram tocados desde antes do deploy (25/11) nunca passaram
-- pelo trigger, então 1690 posts ficaram sem tarefa vinculada no Calendário de Conteúdo
-- (346 ainda não publicados — viram card aberto; 1344 já publicados — viram card já
-- concluído, só pra manter o histórico consistente, sem gerar ruído na tela de tarefas).
-- Já aplicado em produção.
INSERT INTO agency_tasks (
  title, account_id, assigned_to_staff_id, responsible_role, area, priority, status,
  start_date, due_date, recurrence, created_by, social_post_id, completed_at
)
SELECT
  CASE classify_social_post_type(sp.format, sp.form)
    WHEN 'video' THEN 'Vídeo: ' || sp.title
    WHEN 'carrossel' THEN 'Carrossel: ' || sp.title
    ELSE 'Arte: ' || sp.title
  END,
  sp.account_id,
  CASE classify_social_post_type(sp.format, sp.form) WHEN 'video' THEN c.vm_responsible_id ELSE c.sm_responsible_id END,
  CASE classify_social_post_type(sp.format, sp.form) WHEN 'video' THEN 'vm' ELSE 'sm' END,
  CASE classify_social_post_type(sp.format, sp.form) WHEN 'video' THEN 'video_maker'::task_area ELSE 'social_media'::task_area END,
  'media'::task_priority,
  (CASE WHEN sp.status = 'publicado' THEN 'concluido' ELSE 'a_fazer' END)::task_status,
  (now() AT TIME ZONE 'America/Sao_Paulo')::date,
  sp.publish_date,
  'unica'::task_recurrence,
  sp.created_by,
  sp.id,
  CASE WHEN sp.status = 'publicado' THEN COALESCE(sp.status_updated_at, sp.updated_at) END
FROM social_posts sp
LEFT JOIN LATERAL (
  SELECT * FROM agency_clients c2
   WHERE c2.account_id = sp.account_id AND c2.status <> 'cancelado'
   ORDER BY (CASE classify_social_post_type(sp.format, sp.form) WHEN 'video' THEN c2.vm_responsible_id ELSE c2.sm_responsible_id END IS NULL), c2.created_at DESC
   LIMIT 1
) c ON true
WHERE NOT EXISTS (SELECT 1 FROM agency_tasks t WHERE t.social_post_id = sp.id);
