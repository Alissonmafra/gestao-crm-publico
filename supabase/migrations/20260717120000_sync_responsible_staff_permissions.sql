-- Marcar alguém como responsável (SM/VM/Tráfego Pago) em agency_clients não
-- concedia acesso de verdade à conta (accounts.SELECT via RLS exige uma linha
-- em staff_client_permissions) — dois sistemas desconectados, o que já deixou
-- vários funcionários sem ver clientes que são responsáveis. Este trigger
-- garante a permissão automaticamente sempre que um responsável é definido
-- (ou quando a conta é vinculada depois). Só concede, nunca revoga — trocar
-- de responsável não tira o acesso de quem saiu, só garante o de quem entrou.

CREATE OR REPLACE FUNCTION public.sync_responsible_staff_permissions()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.account_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.sm_responsible_id IS NOT NULL THEN
    INSERT INTO public.staff_client_permissions (staff_id, account_id)
    VALUES (NEW.sm_responsible_id, NEW.account_id)
    ON CONFLICT (staff_id, account_id) DO NOTHING;
  END IF;

  IF NEW.vm_responsible_id IS NOT NULL THEN
    INSERT INTO public.staff_client_permissions (staff_id, account_id)
    VALUES (NEW.vm_responsible_id, NEW.account_id)
    ON CONFLICT (staff_id, account_id) DO NOTHING;
  END IF;

  IF NEW.tp_responsible_id IS NOT NULL THEN
    INSERT INTO public.staff_client_permissions (staff_id, account_id)
    VALUES (NEW.tp_responsible_id, NEW.account_id)
    ON CONFLICT (staff_id, account_id) DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_responsible_staff_permissions ON public.agency_clients;
CREATE TRIGGER trg_sync_responsible_staff_permissions
AFTER INSERT OR UPDATE OF account_id, sm_responsible_id, vm_responsible_id, tp_responsible_id
ON public.agency_clients
FOR EACH ROW
EXECUTE FUNCTION public.sync_responsible_staff_permissions();
