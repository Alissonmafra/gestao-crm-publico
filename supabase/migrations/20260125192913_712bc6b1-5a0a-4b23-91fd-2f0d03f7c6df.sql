-- Criar bucket para armazenar mídias do WhatsApp (áudios, imagens, etc.)
INSERT INTO storage.buckets (id, name, public)
VALUES ('whatsapp-media', 'whatsapp-media', true)
ON CONFLICT (id) DO NOTHING;

-- Política para permitir leitura pública
CREATE POLICY "whatsapp_media_public_read"
ON storage.objects FOR SELECT
USING (bucket_id = 'whatsapp-media');

-- Política para permitir upload pelo service role (edge functions)
CREATE POLICY "whatsapp_media_service_upload"
ON storage.objects FOR INSERT
WITH CHECK (bucket_id = 'whatsapp-media');

-- Política para permitir update pelo service role
CREATE POLICY "whatsapp_media_service_update"
ON storage.objects FOR UPDATE
USING (bucket_id = 'whatsapp-media');

-- Política para permitir delete pelo service role
CREATE POLICY "whatsapp_media_service_delete"
ON storage.objects FOR DELETE
USING (bucket_id = 'whatsapp-media');