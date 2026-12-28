-- Adicionar colunas na tabela whatsapp_campaigns
ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS recipients_source text NOT NULL DEFAULT 'crm';

ALTER TABLE whatsapp_campaigns
ADD COLUMN IF NOT EXISTS uploaded_list_name text;

-- Adicionar colunas na tabela whatsapp_campaign_recipients
ALTER TABLE whatsapp_campaign_recipients
ADD COLUMN IF NOT EXISTS name text;

ALTER TABLE whatsapp_campaign_recipients
ADD COLUMN IF NOT EXISTS email text;

ALTER TABLE whatsapp_campaign_recipients
ADD COLUMN IF NOT EXISTS city text;

ALTER TABLE whatsapp_campaign_recipients
ADD COLUMN IF NOT EXISTS uf text;

ALTER TABLE whatsapp_campaign_recipients
ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'crm';

ALTER TABLE whatsapp_campaign_recipients
ADD COLUMN IF NOT EXISTS extra_data jsonb DEFAULT '{}'::jsonb;