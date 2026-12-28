-- A política de UPDATE/INSERT/DELETE de agency_clients só liberava para
-- user_roles.role='admin' (admin global). Funcionários cadastrados em
-- agency_staff com role 'owner' ou 'admin' (ex.: CS da Barbara na aba
-- Priorização) tinham a escrita silenciosamente bloqueada pelo RLS — o
-- Supabase não retorna erro quando um UPDATE sem .select() afeta 0 linhas
-- por causa de RLS, então a tela parecia salvar e nada persistia.
CREATE POLICY "Agency staff owner/admin podem gerenciar agency_clients"
ON public.agency_clients
FOR ALL
USING (current_agency_staff_role() = ANY (ARRAY['owner', 'admin']))
WITH CHECK (current_agency_staff_role() = ANY (ARRAY['owner', 'admin']));
