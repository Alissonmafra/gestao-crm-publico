-- Limpeza de dados: séries de tarefa sem cliente cadastrado (account_id IS NULL) —
-- ficavam pendentes indefinidamente no painel "séries sem cliente cadastrado" da
-- Gestão de Tarefas. Desativa as que ainda estavam ativas e arquiva os cards abertos.
-- O painel (useOrphanTaskSeries) tinha um bug relacionado: contava tarefas não
-- concluídas SEM excluir as já arquivadas, por isso mostrava "99 pendentes" quando só
-- 3 ainda estavam realmente abertas — corrigido junto no hook.
UPDATE agency_task_series SET active = false WHERE account_id IS NULL AND active;

UPDATE agency_tasks SET archived = true, archived_at = now()
 WHERE account_id IS NULL AND status <> 'concluido' AND NOT archived;
