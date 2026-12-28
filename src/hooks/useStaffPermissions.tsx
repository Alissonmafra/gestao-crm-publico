import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { withTimeout } from '@/lib/withTimeout';

export interface StaffPermissions {
  isAgencyStaff: boolean;
  staffRole: string | null;
  canDashboard: boolean;
  canLeads: boolean;
  canKanban: boolean;
  canWhatsapp: boolean;
  canCampaigns: boolean;
  canCalendar: boolean;
  canFiles: boolean;
  canFunnelConfig: boolean;
  canTeam: boolean;
}

const DEFAULT_PERMISSIONS: StaffPermissions = {
  isAgencyStaff: false,
  staffRole: null,
  canDashboard: false,
  canLeads: false,
  canKanban: false,
  canWhatsapp: false,
  canCampaigns: false,
  canCalendar: false,
  canFiles: false,
  canFunnelConfig: false,
  canTeam: false,
};

const FULL_PERMISSIONS: StaffPermissions = {
  isAgencyStaff: false,
  staffRole: null,
  canDashboard: true,
  canLeads: true,
  canKanban: true,
  canWhatsapp: true,
  canCampaigns: true,
  canCalendar: true,
  canFiles: true,
  canFunnelConfig: true,
  canTeam: true,
};

export function useStaffPermissions() {
  const { user } = useAuth();
  const { currentAccount } = useCurrentAccount();
  const [permissions, setPermissions] = useState<StaffPermissions>(DEFAULT_PERMISSIONS);
  const [loading, setLoading] = useState(true);

  const fetchPermissions = useCallback(async () => {
    if (!user || !currentAccount?.id) {
      setPermissions(DEFAULT_PERMISSIONS);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      // Verificar se é owner/admin da account (via account_users)
      const [accountUserResult, staffResult] = await Promise.all([
        withTimeout(
          supabase
            .from('account_users')
            .select('role')
            .eq('user_id', user.id)
            .eq('account_id', currentAccount.id)
            .maybeSingle(),
          8_000,
        ),
        withTimeout(
          supabase.rpc('get_staff_permissions', { p_account_id: currentAccount.id }),
          8_000,
        ),
      ]);
      const accountUser = accountUserResult.data;

      // Se for owner ou admin da account, tem acesso total
      if (accountUser && ['owner', 'admin'].includes(accountUser.role || '')) {
        setPermissions({
          ...FULL_PERMISSIONS,
          isAgencyStaff: false,
          staffRole: null,
        });
        setLoading(false);
        return;
      }

      // Verificar se é funcionário da agência
      const staffData = staffResult.data;

      if (staffData && staffData.length > 0) {
        const perm = staffData[0];
        if (perm.is_agency_staff) {
          setPermissions({
            isAgencyStaff: true,
            staffRole: perm.staff_role,
            canDashboard: perm.can_dashboard ?? false,
            canLeads: perm.can_leads ?? false,
            canKanban: perm.can_kanban ?? false,
            canWhatsapp: perm.can_whatsapp ?? false,
            canCampaigns: perm.can_campaigns ?? false,
            canCalendar: perm.can_calendar ?? false,
            canFiles: perm.can_files ?? false,
            canFunnelConfig: perm.can_funnel_config ?? false,
            canTeam: perm.can_team ?? false,
          });
          setLoading(false);
          return;
        }
      }

      // Se é membro da account (não owner/admin), dar acesso total ao próprio CRM
      if (accountUser) {
        setPermissions({
          ...FULL_PERMISSIONS,
          isAgencyStaff: false,
          staffRole: null,
        });
        setLoading(false);
        return;
      }

      // Sem permissões
      setPermissions(DEFAULT_PERMISSIONS);
    } catch (error) {
      console.error('Error fetching staff permissions:', error);
      setPermissions(DEFAULT_PERMISSIONS);
    } finally {
      setLoading(false);
    }
  }, [user, currentAccount]);

  useEffect(() => {
    fetchPermissions();
  }, [fetchPermissions]);

  return { permissions, loading, refetch: fetchPermissions };
}
