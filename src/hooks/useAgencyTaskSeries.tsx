import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { AgencyTaskSeries } from '@/types/agency-task';

export function useAgencyTaskSeries(accountId?: string | null) {
  return useQuery({
    queryKey: ['agency-task-series', accountId || 'all'],
    queryFn: async () => {
      let q = supabase
        .from('agency_task_series')
        .select('*, account:accounts(id,name), assignee:agency_staff(id,name,email)')
        .order('created_at', { ascending: false });
      if (accountId) q = q.eq('account_id', accountId);
      const { data, error } = await q;
      if (error) throw error;
      return data as any[];
    },
  });
}

export interface CreateSeriesPayload {
  title: string;
  description?: string | null;
  account_id: string | null;
  assigned_to_staff_id?: string | null;
  area: string;
  priority: string;
  recurrence_type: 'diaria' | 'semanal' | 'quinzenal' | 'mensal' | 'trimestral';
  business_days_only?: boolean;
  weekdays?: number[] | null;
  start_date: string;
  end_date: string;
  end_source?: 'contract' | 'manual';
  observations?: string | null;
  drive_url?: string | null;
  template_id?: string | null;
}

export function useCreateAgencyTaskSeries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateSeriesPayload) => {
      const { data: u } = await supabase.auth.getUser();
      const { data: series, error } = await supabase
        .from('agency_task_series')
        .insert({ ...(payload as any), created_by: u.user?.id, active: true })
        .select()
        .single();
      if (error) throw error;
      // Gera primeira leva de ocorrências
      const { error: rpcErr } = await supabase.rpc('generate_series_occurrences', {
        p_series_id: series.id,
        p_horizon_days: 180,
      });
      if (rpcErr) throw rpcErr;
      return series as AgencyTaskSeries;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-task-series'] });
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      toast.success('Série recorrente criada e ocorrências geradas');
    },
    onError: (e: any) => toast.error(e.message || 'Erro ao criar série'),
  });
}

export function useCancelAgencyTaskSeries() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ seriesId, removeFuture = true }: { seriesId: string; removeFuture?: boolean }) => {
      const { error: e1 } = await supabase
        .from('agency_task_series')
        .update({ active: false })
        .eq('id', seriesId);
      if (e1) throw e1;
      if (removeFuture) {
        const today = new Date().toISOString().slice(0, 10);
        const { error: e2 } = await supabase
          .from('agency_tasks')
          .delete()
          .eq('series_id', seriesId)
          .eq('status', 'a_fazer')
          .gte('occurrence_date', today);
        if (e2) throw e2;
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-task-series'] });
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      toast.success('Série cancelada');
    },
    onError: (e: any) => toast.error(e.message || 'Erro ao cancelar série'),
  });
}

export function useUpdateSeriesScope() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      seriesId,
      updates,
      scope,
      fromOccurrenceDate,
    }: {
      seriesId: string;
      updates: Partial<{
        title: string;
        description: string | null;
        assigned_to_staff_id: string | null;
        area: string;
        priority: string;
        observations: string | null;
        drive_url: string | null;
      }>;
      scope: 'future' | 'all';
      fromOccurrenceDate?: string;
    }) => {
      // Atualiza série (template para futuras gerações)
      const { error: eS } = await supabase
        .from('agency_task_series')
        .update(updates as any)
        .eq('id', seriesId);
      if (eS) throw eS;

      // Atualiza ocorrências
      let q = supabase
        .from('agency_tasks')
        .update(updates as any)
        .eq('series_id', seriesId);
      if (scope === 'future' && fromOccurrenceDate) {
        q = q.gte('occurrence_date', fromOccurrenceDate);
      }
      // Não mexer nas concluídas
      q = q.neq('status', 'concluido');
      const { error: eT } = await q;
      if (eT) throw eT;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['agency-task-series'] });
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      toast.success('Série atualizada');
    },
    onError: (e: any) => toast.error(e.message || 'Erro ao atualizar série'),
  });
}

export function useGenerateOccurrencesBatch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (seriesId: string) => {
      const { data, error } = await supabase.rpc('generate_series_occurrences', {
        p_series_id: seriesId,
        p_horizon_days: 180,
      });
      if (error) throw error;
      return data as number;
    },
    onSuccess: (count) => {
      qc.invalidateQueries({ queryKey: ['agency-tasks'] });
      qc.invalidateQueries({ queryKey: ['agency-task-series'] });
      toast.success(`${count} novas ocorrências geradas`);
    },
    onError: (e: any) => toast.error(e.message || 'Erro ao gerar ocorrências'),
  });
}
