-- Mesma causa raiz do bug de 10/11 (migration agency_clients_staff_manage_policy):
-- o Supabase não retorna erro quando um UPDATE sem .select() é bloqueado por
-- RLS e afeta 0 linhas, então a tela de Priorização (Curva ABC/Sprint) parecia
-- salvar e não persistia. Daquela vez corrigimos para staff 'owner'/'admin',
-- mas a aba de Priorização também é usada por colaboradores (ex.: equipe de
-- CS), que não tinham NENHUMA policy de UPDATE em agency_clients.
--
-- Liberamos UPDATE para 'colaborador', mas travado por trigger: só os campos
-- curva_abc e sprint podem mudar para esse papel. Qualquer outro campo
-- continua bloqueado, agora com erro explícito em vez de falha silenciosa.
CREATE POLICY "Colaboradores podem editar curva_abc/sprint"
ON public.agency_clients
FOR UPDATE
USING (current_agency_staff_role() = 'colaborador')
WITH CHECK (current_agency_staff_role() = 'colaborador');

CREATE OR REPLACE FUNCTION public.restrict_colaborador_client_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
BEGIN
  IF current_agency_staff_role() = 'colaborador'
     AND (to_jsonb(NEW) - 'curva_abc' - 'sprint' - 'updated_at')
         IS DISTINCT FROM (to_jsonb(OLD) - 'curva_abc' - 'sprint' - 'updated_at') THEN
    RAISE EXCEPTION 'Colaboradores só podem editar Curva ABC e Sprint neste cadastro.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_restrict_colaborador_client_fields ON public.agency_clients;
CREATE TRIGGER trg_restrict_colaborador_client_fields
BEFORE UPDATE ON public.agency_clients
FOR EACH ROW EXECUTE FUNCTION public.restrict_colaborador_client_fields();
