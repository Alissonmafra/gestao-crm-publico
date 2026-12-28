-- Adicionar novos valores ao enum post_status
ALTER TYPE post_status ADD VALUE IF NOT EXISTS 'ajuste_necessario';
ALTER TYPE post_status ADD VALUE IF NOT EXISTS 'ajuste_realizado';
ALTER TYPE post_status ADD VALUE IF NOT EXISTS 'aprovado_para_publicar';