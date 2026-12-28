-- Permitir que toda a equipe da agência (incluindo colaboradores) leia agency_clients,
-- necessário para resolver nomes dos clientes nas tarefas e listar clientes do staff.
CREATE POLICY "Agency members podem ver agency_clients"
  ON public.agency_clients
  FOR SELECT
  TO authenticated
  USING (public.is_agency_member());