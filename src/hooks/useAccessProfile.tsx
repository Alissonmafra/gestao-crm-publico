import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { withTimeout } from '@/lib/withTimeout';

export interface AccessProfile {
  isAdmin: boolean;
  isStaff: boolean;
  staffId: string | null;
  staffRole: string | null;
  canChat: boolean;
  canCreateTasks: boolean;
  canEditTasks: boolean;
  canDeleteTasks: boolean;
  /** Vê o módulo Comercial (admin, owner/admin ou can_commercial). */
  canCommercial: boolean;
  /** Edita conteúdo do Comercial (roteiro, catálogo): admin ou owner/admin. */
  isCommercialManager: boolean;
}

const EMPTY_ACCESS: AccessProfile = {
  isAdmin: false,
  isStaff: false,
  staffId: null,
  staffRole: null,
  canChat: false,
  canCreateTasks: false,
  canEditTasks: false,
  canDeleteTasks: false,
  canCommercial: false,
  isCommercialManager: false,
};

export function useAccessProfile() {
  const { user } = useAuth();

  const query = useQuery({
    queryKey: ['access-profile', user?.id],
    enabled: !!user?.id,
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
    retry: 1,
    queryFn: async (): Promise<AccessProfile> => {
      if (!user?.id) return EMPTY_ACCESS;

      const [roleResult, staffResult] = await Promise.all([
        withTimeout(
          supabase
            .from('user_roles')
            .select('role')
            .eq('user_id', user.id)
            .eq('role', 'admin')
            .maybeSingle(),
          8_000,
        ),
        withTimeout(
          supabase
            .from('agency_staff')
            .select('id, role, can_chat, can_create_tasks, can_edit_tasks, can_delete_tasks, can_commercial')
            .eq('user_id', user.id)
            .eq('is_active', true)
            .maybeSingle(),
          8_000,
        ),
      ]);

      if (roleResult.error) throw roleResult.error;
      if (staffResult.error) throw staffResult.error;

      const staff = staffResult.data;
      const isAdmin = !!roleResult.data;
      const isStaff = !!staff;
      const isOwnerOrAdminStaff = staff?.role === 'owner' || staff?.role === 'admin';

      return {
        isAdmin,
        isStaff,
        staffId: staff?.id ?? null,
        staffRole: staff?.role ?? null,
        canChat: isAdmin || staff?.can_chat === true || isOwnerOrAdminStaff,
        canCreateTasks: isAdmin || isOwnerOrAdminStaff || (isStaff && staff?.can_create_tasks !== false),
        canEditTasks: isAdmin || isOwnerOrAdminStaff || (isStaff && staff?.can_edit_tasks !== false),
        canDeleteTasks: isAdmin || isOwnerOrAdminStaff || (isStaff && staff?.can_delete_tasks !== false),
        canCommercial: isAdmin || isOwnerOrAdminStaff || (staff as any)?.can_commercial === true,
        isCommercialManager: isAdmin || isOwnerOrAdminStaff,
      };
    },
  });

  return {
    ...EMPTY_ACCESS,
    ...query.data,
    loading: !!user && query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
}