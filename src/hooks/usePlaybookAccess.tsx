import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';

export interface PlaybookAccess {
  isLoading: boolean;
  isAdmin: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  isReader: boolean;
}

export function usePlaybookAccess(): PlaybookAccess {
  const { user } = useAuth();
  const [state, setState] = useState<PlaybookAccess>({
    isLoading: true,
    isAdmin: false,
    canCreate: false,
    canEdit: false,
    canDelete: false,
    isReader: false,
  });

  useEffect(() => {
    if (!user) {
      setState((s) => ({ ...s, isLoading: false }));
      return;
    }
    (async () => {
      // Admin global?
      const { data: roleRow } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user.id)
        .eq('role', 'admin')
        .maybeSingle();

      if (roleRow) {
        setState({
          isLoading: false,
          isAdmin: true,
          canCreate: true,
          canEdit: true,
          canDelete: true,
          isReader: true,
        });
        return;
      }

      // Staff owner/admin?
      const { data: staff } = await supabase
        .from('agency_staff')
        .select('role')
        .eq('user_id', user.id)
        .eq('is_active', true)
        .maybeSingle();

      if (staff && (staff.role === 'owner' || staff.role === 'admin')) {
        setState({
          isLoading: false,
          isAdmin: false,
          canCreate: true,
          canEdit: true,
          canDelete: true,
          isReader: true,
        });
        return;
      }

      // Permissões individuais
      const { data: perm } = await supabase
        .from('playbook_permissions')
        .select('can_create, can_edit, can_delete')
        .eq('user_id', user.id)
        .maybeSingle();

      setState({
        isLoading: false,
        isAdmin: false,
        canCreate: !!perm?.can_create,
        canEdit: !!perm?.can_edit,
        canDelete: !!perm?.can_delete,
        isReader: !!staff,
      });
    })();
  }, [user]);

  return state;
}
