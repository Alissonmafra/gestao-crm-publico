import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { useIsAdmin } from '@/hooks/useIsAdmin';
import { useStaffPermissions } from '@/hooks/useStaffPermissions';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { supabase } from '@/integrations/supabase/client';

/**
 * Hook para verificar se o usuário pode editar documentos de estratégia.
 * 
 * Pode editar:
 * - Admin (has_role admin)
 * - Staff da agência com canCalendar
 * - Owner/admin da account
 * 
 * Não pode editar (read-only):
 * - Membros comuns da account (clientes)
 */
export function useCanEditStrategy() {
  const { user } = useAuth();
  const { isAdmin, loading: adminLoading } = useIsAdmin();
  const { permissions, loading: permissionsLoading } = useStaffPermissions();
  const { currentAccount } = useCurrentAccount();
  const [isAccountAdmin, setIsAccountAdmin] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAccountAdmin = async () => {
      if (!user || !currentAccount) {
        setIsAccountAdmin(false);
        setLoading(false);
        return;
      }

      try {
        // Verificar se é owner/admin da account
        const { data, error } = await supabase
          .from('account_users')
          .select('role')
          .eq('account_id', currentAccount.id)
          .eq('user_id', user.id)
          .maybeSingle();

        if (error) {
          console.error('Erro ao verificar role:', error);
          setIsAccountAdmin(false);
        } else {
          setIsAccountAdmin(data?.role === 'owner' || data?.role === 'admin');
        }
      } catch (error) {
        console.error('Erro:', error);
        setIsAccountAdmin(false);
      } finally {
        setLoading(false);
      }
    };

    if (!adminLoading && !permissionsLoading) {
      checkAccountAdmin();
    }
  }, [user, currentAccount, adminLoading, permissionsLoading]);

  const isLoading = adminLoading || permissionsLoading || loading;

  // Pode editar se:
  // 1. É admin geral
  // 2. É staff com permissão de calendário
  // 3. É owner/admin da account
  const canEdit = 
    isAdmin || 
    (permissions.isAgencyStaff && permissions.canCalendar) ||
    isAccountAdmin;

  return {
    canEdit,
    isReadOnly: !canEdit,
    loading: isLoading,
  };
}
