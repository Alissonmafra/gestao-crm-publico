-- Adicionar campos de origem e UTMs na tabela leads
ALTER TABLE leads 
  ADD COLUMN IF NOT EXISTS lead_source text DEFAULT 'Não informado',
  ADD COLUMN IF NOT EXISTS utm_source text,
  ADD COLUMN IF NOT EXISTS utm_medium text,
  ADD COLUMN IF NOT EXISTS utm_campaign text,
  ADD COLUMN IF NOT EXISTS utm_content text,
  ADD COLUMN IF NOT EXISTS utm_term text;

-- Criar índice para filtros por origem
CREATE INDEX IF NOT EXISTS idx_leads_lead_source ON leads(lead_source);