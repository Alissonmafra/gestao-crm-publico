-- Tabela de funcionários da agência
CREATE TABLE public.agency_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  role text NOT NULL DEFAULT 'colaborador', -- 'owner', 'admin', 'colaborador'
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- RLS para agency_staff
ALTER TABLE public.agency_staff ENABLE ROW LEVEL SECURITY;

-- Super admins podem gerenciar toda a equipe
CREATE POLICY "Super admins podem gerenciar agency_staff"
ON public.agency_staff
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Funcionário pode ver seu próprio perfil
CREATE POLICY "Funcionário vê seu próprio perfil"
ON public.agency_staff
FOR SELECT
USING (user_id = auth.uid());

-- Tabela de permissões por funcionário x cliente
CREATE TABLE public.staff_client_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id uuid REFERENCES public.agency_staff(id) ON DELETE CASCADE NOT NULL,
  account_id uuid REFERENCES public.accounts(id) ON DELETE CASCADE NOT NULL,
  
  -- Permissões por tela
  can_dashboard boolean DEFAULT true,
  can_leads boolean DEFAULT true,
  can_kanban boolean DEFAULT true,
  can_whatsapp boolean DEFAULT false,
  can_campaigns boolean DEFAULT false,
  can_calendar boolean DEFAULT true,
  can_files boolean DEFAULT true,
  can_funnel_config boolean DEFAULT false,
  can_team boolean DEFAULT false,
  
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now(),
  
  UNIQUE (staff_id, account_id)
);

-- RLS para staff_client_permissions
ALTER TABLE public.staff_client_permissions ENABLE ROW LEVEL SECURITY;

-- Super admins podem gerenciar todas as permissões
CREATE POLICY "Super admins podem gerenciar permissões"
ON public.staff_client_permissions
FOR ALL
USING (has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Funcionário pode ver suas próprias permissões
CREATE POLICY "Funcionário vê suas permissões"
ON public.staff_client_permissions
FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM public.agency_staff 
    WHERE agency_staff.id = staff_client_permissions.staff_id 
    AND agency_staff.user_id = auth.uid()
  )
);

-- Função para buscar permissões de um funcionário em uma account
CREATE OR REPLACE FUNCTION public.get_staff_permissions(p_account_id uuid)
RETURNS TABLE (
  is_agency_staff boolean,
  staff_role text,
  can_dashboard boolean,
  can_leads boolean,
  can_kanban boolean,
  can_whatsapp boolean,
  can_campaigns boolean,
  can_calendar boolean,
  can_files boolean,
  can_funnel_config boolean,
  can_team boolean
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = 'public'
AS $$
DECLARE
  v_staff_id uuid;
  v_staff_role text;
BEGIN
  -- Buscar staff do usuário logado
  SELECT as2.id, as2.role INTO v_staff_id, v_staff_role
  FROM agency_staff as2
  WHERE as2.user_id = auth.uid() AND as2.is_active = true;
  
  -- Se não é funcionário da agência
  IF v_staff_id IS NULL THEN
    RETURN QUERY SELECT false, NULL::text, NULL::boolean, NULL::boolean, NULL::boolean, 
                        NULL::boolean, NULL::boolean, NULL::boolean,
                        NULL::boolean, NULL::boolean, NULL::boolean;
    RETURN;
  END IF;
  
  -- Owner/Admin da agência tem acesso total
  IF v_staff_role IN ('owner', 'admin') THEN
    RETURN QUERY SELECT true, v_staff_role, true, true, true, true, true, true, true, true, true;
    RETURN;
  END IF;
  
  -- Colaborador: buscar permissões específicas
  RETURN QUERY
  SELECT true, v_staff_role,
         COALESCE(scp.can_dashboard, false), 
         COALESCE(scp.can_leads, false), 
         COALESCE(scp.can_kanban, false),
         COALESCE(scp.can_whatsapp, false), 
         COALESCE(scp.can_campaigns, false), 
         COALESCE(scp.can_calendar, false),
         COALESCE(scp.can_files, false), 
         COALESCE(scp.can_funnel_config, false), 
         COALESCE(scp.can_team, false)
  FROM staff_client_permissions scp
  WHERE scp.staff_id = v_staff_id AND scp.account_id = p_account_id;
END;
$$;

-- Trigger para atualizar updated_at
CREATE TRIGGER update_agency_staff_updated_at
BEFORE UPDATE ON public.agency_staff
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_staff_client_permissions_updated_at
BEFORE UPDATE ON public.staff_client_permissions
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();