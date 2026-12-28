-- Limpeza de dados: o trigger trg_sync_cancelled_client_tasks (20261125100100) só
-- dispara na TRANSIÇÃO pra status='cancelado'. Clientes que já estavam cancelados antes
-- dessa migration nunca passaram por essa transição, então as séries deles continuavam
-- ativas e os cards abertos continuavam aparecendo na Gestão de Tarefas. Aplica a mesma
-- regra do trigger, uma vez, pra quem já estava cancelado.
UPDATE agency_task_series ser
   SET active = false
  FROM agency_clients c
 WHERE c.account_id = ser.account_id AND c.status = 'cancelado' AND ser.active;

UPDATE agency_tasks tk
   SET archived = true, archived_at = now()
  FROM agency_clients c
 WHERE c.account_id = tk.account_id AND c.status = 'cancelado'
   AND tk.status <> 'concluido' AND NOT tk.archived;
