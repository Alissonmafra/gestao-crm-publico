import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from '@/hooks/useCurrentAccount';
import { toast } from 'sonner';

export type RevenueMonth = {
  id: string;
  account_id: string;
  year: number;
  month: number;
  revenue: number;
  sales_count: number | null;
  goal: number | null;
  ad_spend: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type RevenueMonthInput = {
  year: number;
  month: number;
  revenue: number;
  sales_count: number | null;
  goal: number | null;
  ad_spend: number | null;
  notes: string | null;
};

export function useClientRevenue() {
  const queryClient = useQueryClient();
  const { currentAccountId } = useCurrentAccount();
  const queryKey = ['client-revenue', currentAccountId];

  const { data: months = [], isLoading } = useQuery({
    queryKey,
    enabled: !!currentAccountId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('client_revenue_months')
        .select('*')
        .eq('account_id', currentAccountId!)
        .order('year', { ascending: true })
        .order('month', { ascending: true });
      if (error) throw error;
      return (data || []).map((r) => ({
        ...r,
        revenue: Number(r.revenue) || 0,
        goal: r.goal === null ? null : Number(r.goal),
        ad_spend: r.ad_spend === null ? null : Number(r.ad_spend),
      })) as RevenueMonth[];
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey });

  // Um lançamento por mês: se o mês já existe, atualiza.
  const saveMonth = useMutation({
    mutationFn: async (input: RevenueMonthInput) => {
      if (!currentAccountId) throw new Error('Selecione um cliente');
      const { error } = await supabase
        .from('client_revenue_months')
        .upsert(
          { account_id: currentAccountId, ...input },
          { onConflict: 'account_id,year,month' },
        );
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Faturamento salvo');
    },
    onError: (err: Error) => toast.error('Erro ao salvar: ' + err.message),
  });

  const deleteMonth = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('client_revenue_months').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Lançamento excluído');
    },
    onError: (err: Error) => toast.error('Erro ao excluir: ' + err.message),
  });

  const { data: clientStartDate } = useQuery({
    queryKey: ['client-start-date', currentAccountId],
    enabled: !!currentAccountId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agency_clients')
        .select('start_date')
        .eq('account_id', currentAccountId!)
        .not('start_date', 'is', null)
        .order('start_date', { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data?.start_date ?? null;
    },
  });

  return {
    months,
    isLoading,
    saveMonth,
    deleteMonth,
    clientStartDate: clientStartDate ?? null,
    hasAccount: !!currentAccountId,
  };
}
