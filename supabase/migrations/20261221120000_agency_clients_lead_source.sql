-- De onde veio o cliente (indicação, social selling ou anúncio) — pra
-- entender a origem de quem entra, na tela de Movimentação de Clientes.
-- Fica em branco pros clientes já cadastrados até alguém preencher à mão.
ALTER TABLE public.agency_clients
  ADD COLUMN IF NOT EXISTS lead_source text
    CHECK (lead_source IS NULL OR lead_source IN ('indicacao', 'social_selling', 'anuncio'));
