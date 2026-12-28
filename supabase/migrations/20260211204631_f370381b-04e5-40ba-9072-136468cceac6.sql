-- Parte 1: Remover registro duplicado da instância "willian"
DELETE FROM whatsapp_instances 
WHERE id = '8fd1535b-8970-4924-907d-9371c0cad8fe';

-- Parte 2: Adicionar constraint UNIQUE para prevenir futuras duplicatas
ALTER TABLE whatsapp_instances 
ADD CONSTRAINT whatsapp_instances_instance_name_unique 
UNIQUE (instance_name);