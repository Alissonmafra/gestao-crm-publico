-- Liga o passo de cold call à tarefa manual criada para ele, permitindo que
-- o vendedor marque a cold call como feita e feche a tarefa correspondente.
ALTER TABLE public.lead_followup_enrollment_steps
ADD COLUMN task_id uuid REFERENCES public.agency_tasks(id) ON DELETE SET NULL;
