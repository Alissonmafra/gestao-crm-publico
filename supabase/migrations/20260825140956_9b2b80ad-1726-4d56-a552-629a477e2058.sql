ALTER TABLE public.video_shoot_schedules
ADD COLUMN IF NOT EXISTS horario time,
ADD COLUMN IF NOT EXISTS horario_inicio time,
ADD COLUMN IF NOT EXISTS horario_fim time;

UPDATE public.video_shoot_schedules
SET horario_inicio = COALESCE(horario_inicio, horario)
WHERE horario IS NOT NULL
  AND horario_inicio IS NULL;