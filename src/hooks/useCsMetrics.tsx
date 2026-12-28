import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type CsMonthlyMetric = {
  id: string;
  month: string;
  active_clients: number | null;
  off_target_clients: number | null;
  entries: number | null;
  renewals: number | null;
  clients_in_calls: number | null;
  calls_delivered_pct: number | null;
  overdue_clients: number | null;
  upsell_count: number | null;
  ltv_months: number | null;
  notes: string | null;
};

export const METRIC_FIELDS: { key: keyof CsMonthlyMetric; label: string; suffix?: string }[] = [
  { key: 'active_clients', label: 'Clientes ativos' },
  { key: 'off_target_clients', label: 'Fora da meta' },
  { key: 'renewals', label: 'Renovações' },
  { key: 'clients_in_calls', label: 'Clientes nas calls' },
  { key: 'calls_delivered_pct', label: '% calls entregues', suffix: '%' },
  { key: 'overdue_clients', label: 'Inadimplentes' },
  { key: 'upsell_count', label: 'Upsell' },
  { key: 'ltv_months', label: 'LTV (meses)' },
];

const QUERY_KEY = ['cs-monthly-metrics'];

export function useCsMetrics() {
  const queryClient = useQueryClient();

  const { data: metrics = [], isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cs_monthly_metrics')
        .select('*')
        .order('month', { ascending: false });
      if (error) throw error;
      return (data || []) as unknown as CsMonthlyMetric[];
    },
  });

  const upsertMetric = useMutation({
    mutationFn: async (input: Partial<CsMonthlyMetric> & { month: string }) => {
      const { error } = await supabase
        .from('cs_monthly_metrics')
        .upsert(input as any, { onConflict: 'month' });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Métricas salvas');
    },
    onError: (e: Error) => toast.error('Erro ao salvar métricas: ' + e.message),
  });

  const deleteMetric = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cs_monthly_metrics').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Mês removido');
    },
    onError: (e: Error) => toast.error('Erro ao remover: ' + e.message),
  });

  return { metrics, isLoading, upsertMetric, deleteMetric };
}
