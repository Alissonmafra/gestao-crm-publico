import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

/**
 * Define o nível de acesso do usuário no Painel Admin da agência.
 * - Admin global (user_roles) e staff owner/admin: acesso total (financeiro + edição)
 * - Colaborador ativo: somente leitura, sem acesso à parte financeira
 */
export function useAgencyAdminAccess() {
  const { user } = useAuth();
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setCanManage(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data: roleRow } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .eq('role', 'admin')
        .maybeSingle();

      if (roleRow) {
        if (!cancelled) {
          setCanManage(true);
          setLoading(false);
        }
        return;
      }

      const { data: staff } = await supabase
        .from('agency_staff')
        .select('role')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle();

      if (!cancelled) {
        setCanManage(staff?.role === 'owner' || staff?.role === 'admin');
        setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  return { canManage, canSeeFinance: canManage, canEdit: canManage, loading };
}
