-- Limpeza de dados: a geração semanal (20261125100100) só mudou a geração DAQUI PRA
-- FRENTE. Os cards que o sistema antigo já tinha gerado com até 180 dias/fim de
-- contrato de antecedência continuavam visíveis em "A Fazer" com prazo lá na frente
-- (ex.: até 2027-05-14), lotando a Gestão de Tarefas — exatamente o problema que essa
-- mudança deveria resolver. Arquiva (não exclui) os cards ainda não iniciados, vindos de
-- série recorrente, com prazo além da semana atual. Atrasados e tarefas únicas (sem
-- series_id, criadas manualmente com uma data específica) não são tocados.
UPDATE agency_tasks t
   SET archived = true, archived_at = now()
 WHERE t.status = 'a_fazer' AND t.series_id IS NOT NULL AND NOT t.archived
   AND t.due_date > (date_trunc('week', CURRENT_DATE) + interval '6 days')::date;
