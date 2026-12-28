-- Profiles: tighten the INSERT policy so users cannot self-assign admin or foreign account
ALTER POLICY "Usuários podem criar seu próprio perfil" ON public.profiles
WITH CHECK (
  id = auth.uid()
  AND (role IS NULL OR role = 'user')
  AND account_id IS NULL
);

-- Extend the privilege-escalation trigger to also protect INSERT operations
DROP TRIGGER IF EXISTS prevent_profile_privilege_escalation_trg ON public.profiles;
CREATE TRIGGER prevent_profile_privilege_escalation_trg
BEFORE INSERT OR UPDATE ON public.profiles
FOR EACH ROW
EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- WhatsApp instances: remove blanket access for regular account members
DROP POLICY IF EXISTS "Account members manage own whatsapp instances" ON public.whatsapp_instances;

-- Revoke access to sensitive connection columns from authenticated users
REVOKE ALL (evolution_api_token, qr_code_data) ON public.whatsapp_instances FROM authenticated;