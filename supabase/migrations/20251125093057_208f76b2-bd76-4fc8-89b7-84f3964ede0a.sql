-- Adicionar coluna para armazenar o número do WhatsApp conectado
ALTER TABLE whatsapp_instances 
ADD COLUMN IF NOT EXISTS connected_phone TEXT,
ADD COLUMN IF NOT EXISTS profile_picture_url TEXT;

-- Criar índice para buscar por telefone conectado
CREATE INDEX IF NOT EXISTS idx_whatsapp_instances_connected_phone 
ON whatsapp_instances(connected_phone);

-- Limpar QR codes inválidos (imagens base64 antigas)
UPDATE whatsapp_instances 
SET qr_code_data = NULL 
WHERE qr_code_data IS NOT NULL 
AND (qr_code_data LIKE 'data:image%' OR LENGTH(qr_code_data) > 1000);