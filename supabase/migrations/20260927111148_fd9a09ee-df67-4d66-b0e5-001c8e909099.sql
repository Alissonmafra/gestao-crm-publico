ALTER TABLE public.agency_tasks
  ADD CONSTRAINT agency_tasks_start_date_valid_range
    CHECK (start_date IS NULL OR start_date BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
  ADD CONSTRAINT agency_tasks_due_date_valid_range
    CHECK (due_date IS NULL OR due_date BETWEEN DATE '2000-01-01' AND DATE '2100-12-31'),
  ADD CONSTRAINT agency_tasks_occurrence_date_valid_range
    CHECK (occurrence_date IS NULL OR occurrence_date BETWEEN DATE '2000-01-01' AND DATE '2100-12-31');