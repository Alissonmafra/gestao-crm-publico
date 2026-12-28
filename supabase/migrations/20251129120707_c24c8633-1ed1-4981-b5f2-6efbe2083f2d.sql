-- Adicionar colunas para links externos (Reportei e Google Drive) na tabela accounts
ALTER TABLE public.accounts
  ADD COLUMN reportei_url text,
  ADD COLUMN drive_folder_url text;