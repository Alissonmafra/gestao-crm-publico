-- Atualizar o default da URL da Evolution API para incluir /manager
ALTER TABLE whatsapp_instances 
ALTER COLUMN evolution_api_base_url 
SET DEFAULT 'https://evo.example.com/manager';

-- Atualizar instâncias existentes
UPDATE whatsapp_instances 
SET evolution_api_base_url = 'https://evo.example.com/manager'
WHERE evolution_api_base_url = 'https://evo.example.com/';