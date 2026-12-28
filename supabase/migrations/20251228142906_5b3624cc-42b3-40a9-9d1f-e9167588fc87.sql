-- Criar bucket para anexos de leads
INSERT INTO storage.buckets (id, name, public)
VALUES ('lead-attachments', 'lead-attachments', false);

-- Criar tabela para rastrear anexos
CREATE TABLE public.lead_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  account_id UUID NOT NULL,
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size BIGINT,
  mime_type TEXT,
  uploaded_by UUID REFERENCES auth.users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.lead_attachments ENABLE ROW LEVEL SECURITY;

-- Políticas para lead_attachments
CREATE POLICY "Usuários podem ver anexos da sua account"
ON public.lead_attachments FOR SELECT
USING (account_id = get_user_account_id());

CREATE POLICY "Usuários podem criar anexos na sua account"
ON public.lead_attachments FOR INSERT
WITH CHECK (account_id = get_user_account_id());

CREATE POLICY "Usuários podem deletar anexos da sua account"
ON public.lead_attachments FOR DELETE
USING (account_id = get_user_account_id());

CREATE POLICY "Admins podem gerenciar todos os anexos"
ON public.lead_attachments FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Políticas de storage para o bucket lead-attachments
CREATE POLICY "Usuários podem ver anexos de leads da sua account"
ON storage.objects FOR SELECT
USING (
  bucket_id = 'lead-attachments' AND
  EXISTS (
    SELECT 1 FROM leads l
    WHERE l.id::text = (storage.foldername(name))[1]
    AND l.account_id = get_user_account_id()
  )
);

CREATE POLICY "Usuários podem fazer upload de anexos de leads"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'lead-attachments' AND
  EXISTS (
    SELECT 1 FROM leads l
    WHERE l.id::text = (storage.foldername(name))[1]
    AND l.account_id = get_user_account_id()
  )
);

CREATE POLICY "Usuários podem deletar anexos de leads da sua account"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'lead-attachments' AND
  EXISTS (
    SELECT 1 FROM leads l
    WHERE l.id::text = (storage.foldername(name))[1]
    AND l.account_id = get_user_account_id()
  )
);

CREATE POLICY "Admins podem gerenciar todos os anexos de leads"
ON storage.objects FOR ALL
USING (bucket_id = 'lead-attachments' AND has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (bucket_id = 'lead-attachments' AND has_role(auth.uid(), 'admin'::app_role));