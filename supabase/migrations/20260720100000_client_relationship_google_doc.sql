-- Guarda o Google Doc (documentId) já criado pra cada cliente, dentro da
-- pasta compartilhada do Drive da agência, onde o histórico de
-- relacionamento é acumulado semanalmente pelo client-relationship-doc-writer.
ALTER TABLE public.client_relationship_settings ADD COLUMN IF NOT EXISTS google_doc_id text;
