-- Create content_channels table
CREATE TABLE public.content_channels (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create content_formats table
CREATE TABLE public.content_formats (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create content_types table
CREATE TABLE public.content_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Create content_retina_categories table
CREATE TABLE public.content_retina_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  order_index integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.content_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_formats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_retina_categories ENABLE ROW LEVEL SECURITY;

-- RLS for content_channels
CREATE POLICY "Admins podem gerenciar todos os canais" ON public.content_channels
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Staff podem gerenciar canais de clientes" ON public.content_channels
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM staff_client_permissions scp
      JOIN agency_staff ast ON ast.id = scp.staff_id
      WHERE scp.account_id = content_channels.account_id
        AND ast.user_id = auth.uid()
        AND ast.is_active = true
        AND scp.can_calendar = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM staff_client_permissions scp
      JOIN agency_staff ast ON ast.id = scp.staff_id
      WHERE scp.account_id = content_channels.account_id
        AND ast.user_id = auth.uid()
        AND ast.is_active = true
        AND scp.can_calendar = true
    )
  );

CREATE POLICY "Usuarios podem ver canais da sua account" ON public.content_channels
  FOR SELECT USING (account_id = get_user_account_id());

-- RLS for content_formats
CREATE POLICY "Admins podem gerenciar todos os formatos" ON public.content_formats
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Staff podem gerenciar formatos de clientes" ON public.content_formats
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM staff_client_permissions scp
      JOIN agency_staff ast ON ast.id = scp.staff_id
      WHERE scp.account_id = content_formats.account_id
        AND ast.user_id = auth.uid()
        AND ast.is_active = true
        AND scp.can_calendar = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM staff_client_permissions scp
      JOIN agency_staff ast ON ast.id = scp.staff_id
      WHERE scp.account_id = content_formats.account_id
        AND ast.user_id = auth.uid()
        AND ast.is_active = true
        AND scp.can_calendar = true
    )
  );

CREATE POLICY "Usuarios podem ver formatos da sua account" ON public.content_formats
  FOR SELECT USING (account_id = get_user_account_id());

-- RLS for content_types
CREATE POLICY "Admins podem gerenciar todos os tipos" ON public.content_types
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Staff podem gerenciar tipos de clientes" ON public.content_types
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM staff_client_permissions scp
      JOIN agency_staff ast ON ast.id = scp.staff_id
      WHERE scp.account_id = content_types.account_id
        AND ast.user_id = auth.uid()
        AND ast.is_active = true
        AND scp.can_calendar = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM staff_client_permissions scp
      JOIN agency_staff ast ON ast.id = scp.staff_id
      WHERE scp.account_id = content_types.account_id
        AND ast.user_id = auth.uid()
        AND ast.is_active = true
        AND scp.can_calendar = true
    )
  );

CREATE POLICY "Usuarios podem ver tipos da sua account" ON public.content_types
  FOR SELECT USING (account_id = get_user_account_id());

-- RLS for content_retina_categories
CREATE POLICY "Admins podem gerenciar todas as categorias RETINA" ON public.content_retina_categories
  FOR ALL USING (has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Staff podem gerenciar categorias RETINA de clientes" ON public.content_retina_categories
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM staff_client_permissions scp
      JOIN agency_staff ast ON ast.id = scp.staff_id
      WHERE scp.account_id = content_retina_categories.account_id
        AND ast.user_id = auth.uid()
        AND ast.is_active = true
        AND scp.can_calendar = true
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM staff_client_permissions scp
      JOIN agency_staff ast ON ast.id = scp.staff_id
      WHERE scp.account_id = content_retina_categories.account_id
        AND ast.user_id = auth.uid()
        AND ast.is_active = true
        AND scp.can_calendar = true
    )
  );

CREATE POLICY "Usuarios podem ver categorias RETINA da sua account" ON public.content_retina_categories
  FOR SELECT USING (account_id = get_user_account_id());

-- Function to create default content options for a new account
CREATE OR REPLACE FUNCTION public.create_default_content_options(p_account_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Insert default channels
  INSERT INTO public.content_channels (account_id, name, order_index) VALUES
    (p_account_id, 'Instagram', 0),
    (p_account_id, 'Facebook', 1),
    (p_account_id, 'YouTube', 2),
    (p_account_id, 'TikTok', 3),
    (p_account_id, 'LinkedIn', 4);

  -- Insert default formats
  INSERT INTO public.content_formats (account_id, name, order_index) VALUES
    (p_account_id, 'Post Simples', 0),
    (p_account_id, 'Carrossel', 1),
    (p_account_id, 'Reels', 2),
    (p_account_id, 'Story', 3),
    (p_account_id, 'Feed', 4);

  -- Insert default types
  INSERT INTO public.content_types (account_id, name, order_index) VALUES
    (p_account_id, 'Vídeo', 0),
    (p_account_id, 'Imagem', 1),
    (p_account_id, 'Texto', 2),
    (p_account_id, 'Carrossel de Imagens', 3),
    (p_account_id, 'GIF', 4);

  -- Insert default RETINA categories
  INSERT INTO public.content_retina_categories (account_id, name, order_index) VALUES
    (p_account_id, 'Relacionamento', 0),
    (p_account_id, 'Engajamento', 1),
    (p_account_id, 'Transformação', 2),
    (p_account_id, 'Interação', 3),
    (p_account_id, 'Níveis de Consciência', 4),
    (p_account_id, 'Autoridade', 5);
END;
$$;

-- Trigger function to create content options on new account
CREATE OR REPLACE FUNCTION public.create_content_options_on_account()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.create_default_content_options(NEW.id);
  RETURN NEW;
END;
$$;

-- Create trigger for new accounts
CREATE TRIGGER create_content_options_trigger
  AFTER INSERT ON public.accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.create_content_options_on_account();

-- Populate existing accounts with default options
DO $$
DECLARE
  acc_id uuid;
BEGIN
  FOR acc_id IN SELECT id FROM public.accounts
  LOOP
    -- Only insert if account doesn't have any options yet
    IF NOT EXISTS (SELECT 1 FROM public.content_channels WHERE account_id = acc_id) THEN
      PERFORM public.create_default_content_options(acc_id);
    END IF;
  END LOOP;
END;
$$;