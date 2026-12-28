-- Adicionar coluna direction para indicar direção da mensagem
ALTER TABLE public.lead_interactions
ADD COLUMN IF NOT EXISTS direction text DEFAULT 'in';

-- Comentário explicativo
COMMENT ON COLUMN public.lead_interactions.direction IS 'Direção da mensagem: in = do lead, out = da empresa';