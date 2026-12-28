import { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth } from './useAuth';
import { useIsAdmin } from './useIsAdmin';
import { useStaffPermissions } from './useStaffPermissions';
import { useCurrentAccount } from './useCurrentAccount';
import { supabase } from '@/integrations/supabase/client';

interface CanEditResult {
  canEdit: boolean;
  isClient: boolean;
  loading: boolean;
}

/**
 * Hook para determinar se o usuário atual pode editar posts sociais.
 * 
 * Quem PODE editar:
 * - Admin global (has_role admin) ✅
 * - Staff da agência com canCalendar ✅
 * - Owner/Admin da account ✅
 * 
 * Quem NÃO pode editar (apenas visualizar + aprovar):
 * - Membros comuns da account (clientes) ❌
 */
export function useCanEditSocialPost(): CanEditResult {
  const { user } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { permissions, loading: staffLoading } = useStaffPermissions();
  const { currentAccountId } = useCurrentAccount();
  
  const [isAccountAdminOrOwner, setIsAccountAdminOrOwner] = useState(false);
  const [accountRoleLoading, setAccountRoleLoading] = useState(true);

  const checkAccountRole = useCallback(async () => {
    if (!user || !currentAccountId) {
      setIsAccountAdminOrOwner(false);
      setAccountRoleLoading(false);
      return;
    }

    try {
      const { data, error } = await supabase
        .from('account_users')
        .select('role')
        .eq('account_id', currentAccountId)
        .eq('user_id', user.id)
        .maybeSingle();

      if (error) {
        console.error('Error checking account role:', error);
        setIsAccountAdminOrOwner(false);
      } else {
        const role = data?.role;
        setIsAccountAdminOrOwner(role === 'owner' || role === 'admin');
      }
    } catch (err) {
      console.error('Error in checkAccountRole:', err);
      setIsAccountAdminOrOwner(false);
    } finally {
      setAccountRoleLoading(false);
    }
  }, [user, currentAccountId]);

  useEffect(() => {
    checkAccountRole();
  }, [checkAccountRole]);

  const loading = adminLoading || staffLoading || accountRoleLoading;

  const result = useMemo(() => {
    if (loading) {
      return { canEdit: false, isClient: false, loading: true };
    }

    // Admin global pode editar tudo
    if (isAdmin) {
      return { canEdit: true, isClient: false, loading: false };
    }

    // Staff da agência com permissão de calendário pode editar
    if (permissions.isAgencyStaff && permissions.canCalendar) {
      return { canEdit: true, isClient: false, loading: false };
    }

    // Owner/Admin da account pode editar
    if (isAccountAdminOrOwner) {
      return { canEdit: true, isClient: false, loading: false };
    }

    // Membro comum da account (cliente) - não pode editar
    return { canEdit: false, isClient: true, loading: false };
  }, [loading, isAdmin, permissions, isAccountAdminOrOwner]);

  return result;
}
