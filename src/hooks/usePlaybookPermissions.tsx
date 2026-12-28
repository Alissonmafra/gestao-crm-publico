import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface PlaybookPermissionRow {
  id?: string;
  user_id: string;
  can_create: boolean;
  can_edit: boolean;
  can_delete: boolean;
}

export function usePlaybookPermissions() {
  return useQuery({
    queryKey: ['playbook-permissions'],
    queryFn: async () => {
      const { data, error } = await supabase.from('playbook_permissions').select('*');
      if (error) throw error;
      return (data || []) as PlaybookPermissionRow[];
    },
  });
}

export function useUpsertPlaybookPermission() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: PlaybookPermissionRow) => {
      const { error } = await supabase
        .from('playbook_permissions')
        .upsert(
          {
            user_id: input.user_id,
            can_create: input.can_create,
            can_edit: input.can_edit,
            can_delete: input.can_delete,
          },
          { onConflict: 'user_id' },
        );
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['playbook-permissions'] });
      toast.success('Permissões atualizadas');
    },
    onError: (e: any) => toast.error('Erro: ' + e.message),
  });
}
