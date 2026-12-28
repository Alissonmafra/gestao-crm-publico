
-- Helper: normalize names (lower + strip common PT accents + trim)
CREATE OR REPLACE FUNCTION public._norm_name(t text)
RETURNS text
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT lower(translate(coalesce(trim(t),''),
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇáàâãäéèêëíìîïóòôõöúùûüç',
    'AAAAAEEEEIIIIOOOOOUUUUCaaaaaeeeeiiiiooooouuuuc'))
$$;

-- 1) Deduplicate agency_clients by normalized name (keep oldest)
WITH ranked AS (
  SELECT id,
         ROW_NUMBER() OVER (
           PARTITION BY public._norm_name(name)
           ORDER BY created_at ASC NULLS LAST, id ASC
         ) AS rn
  FROM public.agency_clients
)
DELETE FROM public.agency_clients ac
USING ranked r
WHERE ac.id = r.id AND r.rn > 1;

-- 2) Backfill account_id by matching existing accounts by normalized name
UPDATE public.agency_clients ac
SET account_id = a.id
FROM public.accounts a
WHERE ac.account_id IS NULL
  AND public._norm_name(a.name) = public._norm_name(ac.name);

-- 3) For remaining unlinked agency_clients, create a new account and link
DO $$
DECLARE
  r RECORD;
  new_account_id uuid;
  new_slug text;
BEGIN
  FOR r IN SELECT id, name FROM public.agency_clients WHERE account_id IS NULL LOOP
    new_slug := regexp_replace(public._norm_name(r.name), '[^a-z0-9]+', '-', 'g')
                || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,6);

    INSERT INTO public.accounts (name, slug)
    VALUES (r.name, new_slug)
    RETURNING id INTO new_account_id;

    UPDATE public.agency_clients
       SET account_id = new_account_id
     WHERE id = r.id;
  END LOOP;
END $$;

-- 4) Trigger to auto-create/link an account for any new agency_client without one
CREATE OR REPLACE FUNCTION public.ensure_agency_client_account()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  matched_id uuid;
  new_slug text;
BEGIN
  IF NEW.account_id IS NOT NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO matched_id
  FROM public.accounts
  WHERE public._norm_name(name) = public._norm_name(NEW.name)
  LIMIT 1;

  IF matched_id IS NOT NULL THEN
    NEW.account_id := matched_id;
    RETURN NEW;
  END IF;

  new_slug := regexp_replace(public._norm_name(NEW.name), '[^a-z0-9]+', '-', 'g')
              || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,6);

  INSERT INTO public.accounts (name, slug)
  VALUES (NEW.name, new_slug)
  RETURNING id INTO matched_id;

  NEW.account_id := matched_id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_ensure_agency_client_account ON public.agency_clients;
CREATE TRIGGER trg_ensure_agency_client_account
BEFORE INSERT ON public.agency_clients
FOR EACH ROW
EXECUTE FUNCTION public.ensure_agency_client_account();
