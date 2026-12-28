ALTER TABLE public.agency_task_template_items
  ADD COLUMN IF NOT EXISTS business_days_only boolean NOT NULL DEFAULT false;