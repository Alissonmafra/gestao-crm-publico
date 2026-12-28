import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface PlaybookFolder {
  id: string;
  name: string;
  description: string | null;
  icon: string | null;
  color: string | null;
  order_index: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  document_count?: number;
  last_document_update?: string | null;
}

export function usePlaybookFolders() {
  return useQuery({
    queryKey: ['playbook-folders'],
    queryFn: async () => {
      const { data: folders, error } = await supabase
        .from('playbook_folders')
        .select('*')
        .order('order_index', { ascending: true });
      if (error) throw error;

      // Buscar contagem e última atualização por pasta
      const { data: docs } = await supabase
        .from('playbook_documents')
        .select('folder_id, updated_at')
        .neq('status', 'arquivado');

      const counts: Record<string, { count: number; last: string | null }> = {};
      (docs || []).forEach((d: any) => {
        if (!d.folder_id) return;
        const c = counts[d.folder_id] || { count: 0, last: null };
        c.count += 1;
        if (!c.last || d.updated_at > c.last) c.last = d.updated_at;
        counts[d.folder_id] = c;
      });

      return (folders || []).map((f: any) => ({
        ...f,
        document_count: counts[f.id]?.count ?? 0,
        last_document_update: counts[f.id]?.last ?? null,
      })) as PlaybookFolder[];
    },
  });
}

export function useCreateFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<PlaybookFolder>) => {
      const { data: u } = await supabase.auth.getUser();
      const { error, data } = await supabase
        .from('playbook_folders')
        .insert({
          name: input.name!,
          description: input.description || null,
          icon: input.icon || 'Folder',
          color: input.color || '#6366f1',
          order_index: input.order_index ?? 0,
          created_by: u.user?.id,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['playbook-folders'] });
      toast.success('Pasta criada');
    },
    onError: (e: any) => toast.error('Erro ao criar pasta: ' + e.message),
  });
}

export function useUpdateFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<PlaybookFolder> & { id: string }) => {
      const { document_count, last_document_update, created_at, updated_at, ...clean } = patch as any;
      const { error } = await supabase.from('playbook_folders').update(clean).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['playbook-folders'] });
      toast.success('Pasta atualizada');
    },
    onError: (e: any) => toast.error('Erro: ' + e.message),
  });
}

export function useDeleteFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('playbook_folders').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['playbook-folders'] });
      qc.invalidateQueries({ queryKey: ['playbook-documents'] });
      toast.success('Pasta excluída');
    },
    onError: (e: any) => toast.error('Erro: ' + e.message),
  });
}
