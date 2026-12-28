-- Criar tabela de etapas do funil
CREATE TABLE public.pipeline_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  order_index INT NOT NULL DEFAULT 0,
  color TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Habilitar RLS
ALTER TABLE public.pipeline_stages ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para etapas
CREATE POLICY "Usuários autenticados podem visualizar etapas"
ON public.pipeline_stages FOR SELECT
USING (true);

CREATE POLICY "Usuários autenticados podem criar etapas"
ON public.pipeline_stages FOR INSERT
WITH CHECK (true);

CREATE POLICY "Usuários autenticados podem atualizar etapas"
ON public.pipeline_stages FOR UPDATE
USING (true);

CREATE POLICY "Usuários autenticados podem deletar etapas"
ON public.pipeline_stages FOR DELETE
USING (true);

-- Inserir etapas iniciais (migração do código)
INSERT INTO public.pipeline_stages (name, order_index) VALUES
('Novo Lead', 1),
('Em atendimento', 2),
('Em Agendamento', 3),
('Reunião Agendada', 4),
('Proposta Enviada', 5),
('Ganho', 6),
('Perdido', 7),
('Sem interesse', 8),
('Ghost', 9),
('Nutrir', 10);

-- Adicionar coluna stage_id na tabela leads
ALTER TABLE public.leads ADD COLUMN stage_id UUID REFERENCES public.pipeline_stages(id);

-- Migrar dados existentes (matching por nome)
UPDATE public.leads l
SET stage_id = s.id
FROM public.pipeline_stages s
WHERE l.etapa_funil = s.name;

-- Habilitar realtime para pipeline_stages
ALTER PUBLICATION supabase_realtime ADD TABLE public.pipeline_stages;