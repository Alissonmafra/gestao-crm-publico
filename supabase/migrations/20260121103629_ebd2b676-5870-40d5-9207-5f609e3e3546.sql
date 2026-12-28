-- Adicionar colunas de mídia para lead_interactions
ALTER TABLE public.lead_interactions
ADD COLUMN IF NOT EXISTS media_type text,
ADD COLUMN IF NOT EXISTS media_url text,
ADD COLUMN IF NOT EXISTS media_mime_type text,
ADD COLUMN IF NOT EXISTS media_duration integer,
ADD COLUMN IF NOT EXISTS media_filename text;

-- Comentários explicativos
COMMENT ON COLUMN public.lead_interactions.media_type IS 'Tipo de mídia: audio, image, video, document, sticker';
COMMENT ON COLUMN public.lead_interactions.media_url IS 'URL da mídia no WhatsApp (temporária)';
COMMENT ON COLUMN public.lead_interactions.media_mime_type IS 'MIME type: audio/ogg, image/jpeg, etc';
COMMENT ON COLUMN public.lead_interactions.media_duration IS 'Duração em segundos (para áudio/vídeo)';
COMMENT ON COLUMN public.lead_interactions.media_filename IS 'Nome do arquivo (para documentos)';