import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type PlaybookDocumentType =
  | 'playbook'
  | 'procedimento'
  | 'checklist'
  | 'treinamento'
  | 'modelo'
  | 'referencia';

export type PlaybookStatus = 'ativo' | 'rascunho' | 'arquivado';

export interface PlaybookDocument {
  id: string;
  folder_id: string | null;
  title: string;
  description: string | null;
  drive_url: string;
  document_type: PlaybookDocumentType;
  responsible_area: string | null;
  tags: string[] | null;
  status: PlaybookStatus;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentFilters {
  folderId?: string | null;
  search?: string;
  type?: PlaybookDocumentType | 'all';
  status?: PlaybookStatus | 'all';
  area?: string | 'all';
}

export function usePlaybookDocuments(filters: DocumentFilters = {}) {
  return useQuery({
    queryKey: ['playbook-documents', filters],
    queryFn: async () => {
      let q = supabase.from('playbook_documents').select('*').order('updated_at', { ascending: false });

      if (filters.folderId) q = q.eq('folder_id', filters.folderId);
      if (filters.type && filters.type !== 'all') q = q.eq('document_type', filters.type);
      if (filters.status && filters.status !== 'all') q = q.eq('status', filters.status);
      if (filters.area && filters.area !== 'all') q = q.eq('responsible_area', filters.area as any);

      const { data, error } = await q;
      if (error) throw error;

      let rows = (data || []) as PlaybookDocument[];
      const search = filters.search?.trim().toLowerCase();
      if (search) {
        rows = rows.filter(
          (d) =>
            d.title.toLowerCase().includes(search) ||
            (d.description || '').toLowerCase().includes(search) ||
            (d.tags || []).some((t) => t.toLowerCase().includes(search)),
        );
      }
      return rows;
    },
  });
}

export function useCreateDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<PlaybookDocument>) => {
      const { data: u } = await supabase.auth.getUser();
      const { error, data } = await supabase
        .from('playbook_documents')
        .insert({
          folder_id: input.folder_id || null,
          title: input.title!,
          description: input.description || null,
          drive_url: input.drive_url!,
          document_type: input.document_type || 'playbook',
          responsible_area: input.responsible_area || null,
          tags: input.tags || [],
          status: input.status || 'ativo',
          created_by: u.user?.id,
        } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['playbook-documents'] });
      qc.invalidateQueries({ queryKey: ['playbook-folders'] });
      toast.success('Documento criado');
    },
    onError: (e: any) => toast.error('Erro: ' + e.message),
  });
}

export function useUpdateDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<PlaybookDocument> & { id: string }) => {
      const { created_at, updated_at, ...clean } = patch as any;
      const { error } = await supabase.from('playbook_documents').update(clean).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['playbook-documents'] });
      qc.invalidateQueries({ queryKey: ['playbook-folders'] });
      toast.success('Documento atualizado');
    },
    onError: (e: any) => toast.error('Erro: ' + e.message),
  });
}

export function useDeleteDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('playbook_documents').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['playbook-documents'] });
      qc.invalidateQueries({ queryKey: ['playbook-folders'] });
      toast.success('Documento excluído');
    },
    onError: (e: any) => toast.error('Erro: ' + e.message),
  });
}

export const DOCUMENT_TYPE_LABELS: Record<PlaybookDocumentType, string> = {
  playbook: 'Playbook',
  procedimento: 'Procedimento',
  checklist: 'Checklist',
  treinamento: 'Treinamento',
  modelo: 'Modelo',
  referencia: 'Referência',
};

export const STATUS_LABELS: Record<PlaybookStatus, string> = {
  ativo: 'Ativo',
  rascunho: 'Rascunho',
  arquivado: 'Arquivado',
};
