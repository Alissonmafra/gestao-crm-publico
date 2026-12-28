-- Separar trigger: INSERT precisa ser AFTER (para FK do activity_log funcionar)
-- UPDATE continua BEFORE (modifica NEW.completed_at/completed_by)
DROP TRIGGER IF EXISTS trg_log_tasks ON public.agency_tasks;

CREATE TRIGGER trg_log_tasks_after_insert
AFTER INSERT ON public.agency_tasks
FOR EACH ROW EXECUTE FUNCTION public.log_task_changes();

CREATE TRIGGER trg_log_tasks_before_update
BEFORE UPDATE ON public.agency_tasks
FOR EACH ROW EXECUTE FUNCTION public.log_task_changes();