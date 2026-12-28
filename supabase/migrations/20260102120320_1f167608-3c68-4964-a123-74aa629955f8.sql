-- Adicionar campos para rastrear quem alterou o status
ALTER TABLE public.social_posts 
ADD COLUMN IF NOT EXISTS status_updated_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN IF NOT EXISTS status_updated_by UUID REFERENCES public.profiles(id);

-- Comentários para documentação
COMMENT ON COLUMN public.social_posts.status_updated_at IS 'Data/hora da última alteração de status';
COMMENT ON COLUMN public.social_posts.status_updated_by IS 'ID do usuário que alterou o status pela última vez';