-- Horário da captação (além da data) no agendamento de vídeo maker.
ALTER TABLE public.video_shoot_schedules
ADD COLUMN IF NOT EXISTS horario time;
