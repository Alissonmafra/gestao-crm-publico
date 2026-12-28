-- Novo status de produção "Vídeo editado": entre "Editar vídeo" (falta editar) e as
-- próximas etapas (arte/legenda/aprovação) — marca que a edição terminou, sem precisar
-- pular direto pra "Pendente de aprovação".
ALTER TYPE post_status ADD VALUE IF NOT EXISTS 'video_editado';
