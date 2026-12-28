import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface OrphanSeries {
  id: string;
  title: string;
  active: boolean;
  assigned_to_staff_id: string | null;
  assignee_name: string | null;
  pending_tasks: number;
}

export interface OrphanImpactByStaff {
  staff_id: string | null;
  name: string;
  count: number;
}

export function useOrphanTaskSeries() {
  return useQuery({
    queryKey: ['orphan-task-series'],
    queryFn: async (): Promise<OrphanSeries[]> => {
      const { data: series, error } = await supabase
        .from('agency_task_series')
        .select('id, title, active, assigned_to_staff_id')
        .is('account_id', null)
        .order('title');
      if (error) throw error;
      const rows = series || [];
      if (rows.length === 0) return [];

      const seriesIds = rows.map((s: any) => s.id);
      const staffIds = Array.from(
        new Set(rows.map((s: any) => s.assigned_to_staff_id).filter(Boolean))
      );

      const [{ data: staff }, { data: tasks }] = await Promise.all([
        staffIds.length
          ? supabase.from('agency_staff').select('id, name').in('id', staffIds)
          : Promise.resolve({ data: [] as any[] }),
        supabase
          .from('agency_tasks')
          .select('series_id')
          .in('series_id', seriesIds)
          .neq('status', 'concluido')
          .eq('archived', false),
      ]);

      const staffMap = new Map<string, string>();
      (staff || []).forEach((s: any) => staffMap.set(s.id, s.name));

      const countMap = new Map<string, number>();
      (tasks || []).forEach((t: any) => {
        if (t.series_id) countMap.set(t.series_id, (countMap.get(t.series_id) || 0) + 1);
      });

      return rows
        .map((s: any) => ({
          id: s.id,
          title: s.title,
          active: s.active,
          assigned_to_staff_id: s.assigned_to_staff_id ?? null,
          assignee_name: s.assigned_to_staff_id
            ? staffMap.get(s.assigned_to_staff_id) || null
            : null,
          pending_tasks: countMap.get(s.id) || 0,
        }))
        // série sem nenhuma tarefa pendente (tudo concluído ou já arquivado) não precisa
        // de atenção do admin — não aparece no painel.
        .filter((s) => s.pending_tasks > 0)
        .sort((a, b) => b.pending_tasks - a.pending_tasks);
    },
  });
}

export function useSetSeriesAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ seriesId, accountId }: { seriesId: string; accountId: string }) => {
      const { data, error } = await (supabase.rpc as any)('set_series_account', {
        p_series_id: seriesId,
        p_account_id: accountId,
      });
      if (error) throw error;
      return (data as number) ?? 0;
    },
    onSuccess: (count) => {
      toast.success(`Cliente atribuído (${count} tarefa${count === 1 ? '' : 's'} atualizada${count === 1 ? '' : 's'})`);
      qc.invalidateQueries({ queryKey: ['orphan-task-series'] });
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      qc.invalidateQueries({ queryKey: ['agency-task-series'] });
    },
    onError: (e: any) => toast.error(e?.message || 'Erro ao atribuir cliente'),
  });
}

export function useSetTaskAccount() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ taskId, accountId }: { taskId: string; accountId: string }) => {
      const { error } = await (supabase.rpc as any)('set_task_account', {
        p_task_id: taskId,
        p_account_id: accountId,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success('Cliente definido');
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      qc.invalidateQueries({ queryKey: ['orphan-task-series'] });
    },
    onError: (e: any) => toast.error(e?.message || 'Erro ao definir cliente'),
  });
}

export function useCreateAccountAndAssignSeries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ seriesId, newName }: { seriesId: string; newName: string }) => {
      const { data, error } = await (supabase.rpc as any)('create_account_and_assign_series', {
        p_series_id: seriesId,
        p_new_name: newName,
      });
      if (error) throw error;
      return data as string;
    },
    onSuccess: () => {
      toast.success('Cliente criado e vinculado');
      qc.invalidateQueries({ queryKey: ['orphan-task-series'] });
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      qc.invalidateQueries({ queryKey: ['agency-task-series'] });
      qc.invalidateQueries({ queryKey: ['agency-clients'] });
    },
    onError: (e: any) => toast.error(e?.message || 'Erro ao criar cliente'),
  });
}

export function useOrphanImpactByStaff() {
  return useQuery({
    queryKey: ['orphan-impact-by-staff'],
    queryFn: async (): Promise<OrphanImpactByStaff[]> => {
      const { data, error } = await supabase
        .from('agency_tasks')
        .select('assigned_to_staff_id')
        .is('account_id', null)
        .neq('status', 'concluido')
        .eq('archived', false);
      if (error) throw error;
      const counts = new Map<string | null, number>();
      (data || []).forEach((t: any) => {
        const k = t.assigned_to_staff_id || null;
        counts.set(k, (counts.get(k) || 0) + 1);
      });
      const staffIds = Array.from(counts.keys()).filter((k): k is string => !!k);
      const nameMap = new Map<string, string>();
      if (staffIds.length) {
        const { data: staff } = await supabase
          .from('agency_staff')
          .select('id, name')
          .in('id', staffIds);
        (staff || []).forEach((s: any) => nameMap.set(s.id, s.name));
      }
      return Array.from(counts.entries())
        .map(([id, count]) => ({
          staff_id: id,
          name: id ? nameMap.get(id) || 'Sem nome' : 'Sem responsável',
          count,
        }))
        .sort((a, b) => b.count - a.count);
    },
  });
}

