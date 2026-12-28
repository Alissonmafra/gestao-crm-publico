-- Novas etapas de produção interna (antes da aprovação do cliente): gravar
-- vídeo, editar vídeo, criar arte, falta legenda.
ALTER TYPE public.post_status ADD VALUE IF NOT EXISTS 'gravar_video';
ALTER TYPE public.post_status ADD VALUE IF NOT EXISTS 'editar_video';
ALTER TYPE public.post_status ADD VALUE IF NOT EXISTS 'criar_arte';
ALTER TYPE public.post_status ADD VALUE IF NOT EXISTS 'falta_legenda';
