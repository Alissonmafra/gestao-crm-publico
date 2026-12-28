-- Tabela de leads
CREATE TABLE public.leads (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  data_criacao TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  nome TEXT NOT NULL,
  email TEXT,
  telefone TEXT NOT NULL,
  interesse TEXT,
  observacoes TEXT,
  valor NUMERIC,
  cidade TEXT,
  uf TEXT,
  etapa_funil TEXT NOT NULL DEFAULT 'Novo Lead',
  CONSTRAINT leads_etapa_funil_check CHECK (
    etapa_funil IN (
      'Novo Lead',
      'Em atendimento',
      'Em Agendamento',
      'Reunião Agendada',
      'Proposta Enviada',
      'Ganho',
      'Perdido',
      'Sem interesse',
      'Ghost',
      'Nutrir'
    )
  ),
  CONSTRAINT leads_uf_check CHECK (length(uf) <= 2 OR uf IS NULL)
);

-- Índices para performance
CREATE INDEX idx_leads_etapa_funil ON public.leads(etapa_funil);
CREATE INDEX idx_leads_telefone ON public.leads(telefone);
CREATE INDEX idx_leads_data_criacao ON public.leads(data_criacao DESC);

-- Enable RLS
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;

-- Políticas RLS - permitir acesso total para usuários autenticados
CREATE POLICY "Usuários autenticados podem visualizar leads"
  ON public.leads FOR SELECT
  USING (true);

CREATE POLICY "Usuários autenticados podem criar leads"
  ON public.leads FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Usuários autenticados podem atualizar leads"
  ON public.leads FOR UPDATE
  USING (true);

CREATE POLICY "Usuários autenticados podem deletar leads"
  ON public.leads FOR DELETE
  USING (true);

-- Tabela de instâncias WhatsApp
CREATE TABLE public.whatsapp_instances (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  instance_id TEXT,
  instance_name TEXT,
  qr_code_data TEXT,
  status TEXT NOT NULL DEFAULT 'pending_qr',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  evolution_api_base_url TEXT DEFAULT 'https://evo.example.com/',
  evolution_api_token TEXT,
  CONSTRAINT whatsapp_instances_status_check CHECK (
    status IN ('pending_qr', 'connected', 'disconnected')
  )
);

-- Enable RLS
ALTER TABLE public.whatsapp_instances ENABLE ROW LEVEL SECURITY;

-- Políticas RLS
CREATE POLICY "Usuários autenticados podem visualizar instâncias"
  ON public.whatsapp_instances FOR SELECT
  USING (true);

CREATE POLICY "Usuários autenticados podem criar instâncias"
  ON public.whatsapp_instances FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Usuários autenticados podem atualizar instâncias"
  ON public.whatsapp_instances FOR UPDATE
  USING (true);

CREATE POLICY "Usuários autenticados podem deletar instâncias"
  ON public.whatsapp_instances FOR DELETE
  USING (true);

-- Trigger para atualizar updated_at automaticamente
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_whatsapp_instances_updated_at
  BEFORE UPDATE ON public.whatsapp_instances
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();