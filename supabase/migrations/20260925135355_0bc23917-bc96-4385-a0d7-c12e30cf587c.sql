DROP TRIGGER IF EXISTS trg_ensure_agency_client_account ON public.agency_clients;
CREATE TRIGGER trg_ensure_agency_client_account BEFORE INSERT OR UPDATE ON public.agency_clients
FOR EACH ROW WHEN (NEW.account_id IS NULL AND NEW.status IS DISTINCT FROM 'cancelado')
EXECUTE FUNCTION public.ensure_agency_client_account();
UPDATE public.agency_clients SET account_id = NULL WHERE account_id IS NULL AND status <> 'cancelado';