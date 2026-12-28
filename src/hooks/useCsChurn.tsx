import { useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export const CHURN_REASONS = [
  { value: 'financeiro', label: 'Saiu por motivos financeiros' },
  { value: 'inadimplencia', label: 'Falta de pagamento / inadimplência' },
  { value: 'fim_contrato', label: 'Fim de contrato' },
  { value: 'internalizou', label: 'Internalizou o marketing' },
  { value: 'sem_resultado', label: 'Não obteve resultado' },
  { value: 'expectativa', label: 'Expectativas desalinhadas' },
  { value: 'troca_socios', label: 'Troca de sócios' },
  { value: 'empresa_fechou', label: 'Empresa fechou' },
  { value: 'pausa_temporaria', label: 'Pausa temporária' },
  { value: 'outro', label: 'Outro' },
] as const;

export type ChurnReason = (typeof CHURN_REASONS)[number]['value'];

export const reasonLabel = (r: string) =>
  CHURN_REASONS.find((x) => x.value === r)?.label || r;

export type CsChurnRecord = {
  id: string;
  client_id: string | null;
  account_id: string | null;
  client_name: string;
  reason: ChurnReason;
  reason_detail: string | null;
  entry_month: string | null;
  churn_date: string;
  churn_month: string;
  months_active: number | null;
  monthly_value: number | null;
  retention_attempted: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export type ChurnInput = Omit<CsChurnRecord, 'id' | 'created_at' | 'updated_at'>;

const QUERY_KEY = ['cs-churn-records'];

export const monthStart = (d: string | Date) => {
  const dt = typeof d === 'string' ? new Date(d + (d.length === 10 ? 'T00:00:00' : '')) : d;
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`;
};

export const monthsBetween = (start: string | null, end: string | null): number | null => {
  if (!start || !end) return null;
  const s = new Date(start + 'T00:00:00');
  const e = new Date(end + 'T00:00:00');
  const m = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
  return Math.max(0, m);
};

export function useCsChurn() {
  const queryClient = useQueryClient();

  const { data: records = [], isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('cs_churn_records')
        .select('*')
        .order('churn_month', { ascending: false })
        .order('client_name');
      if (error) throw error;
      return (data || []) as unknown as CsChurnRecord[];
    },
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: QUERY_KEY });

  const createRecord = useMutation({
    mutationFn: async (input: Partial<ChurnInput>) => {
      const { error } = await supabase.from('cs_churn_records').insert(input as any);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Motivo de saída registrado');
    },
    onError: (e: Error) => toast.error('Erro ao registrar saída: ' + e.message),
  });

  const updateRecord = useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Partial<ChurnInput>) => {
      const { error } = await supabase.from('cs_churn_records').update(updates as any).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Registro atualizado');
    },
    onError: (e: Error) => toast.error('Erro ao atualizar: ' + e.message),
  });

  const deleteRecord = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('cs_churn_records').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidate();
      toast.success('Registro excluído');
    },
    onError: (e: Error) => toast.error('Erro ao excluir: ' + e.message),
  });

  return { records, isLoading, createRecord, updateRecord, deleteRecord };
}

/** Agregações do painel de CS a partir dos registros de churn. */
export function useChurnAnalytics(records: CsChurnRecord[], monthsWindow = 12) {
  return useMemo(() => {
    const now = new Date();
    const currentMonth = monthStart(now);

    const windowStart = new Date(now.getFullYear(), now.getMonth() - (monthsWindow - 1), 1);
    const inWindow = records.filter((r) => new Date(r.churn_month + 'T00:00:00') >= windowStart);

    const sumValue = (arr: CsChurnRecord[]) => arr.reduce((s, r) => s + (r.monthly_value || 0), 0);

    const currentMonthRecords = records.filter((r) => r.churn_month === currentMonth);

    const byReasonMap = new Map<string, { count: number; value: number; months: number[] }>();
    inWindow.forEach((r) => {
      const cur = byReasonMap.get(r.reason) || { count: 0, value: 0, months: [] };
      cur.count += 1;
      cur.value += r.monthly_value || 0;
      if (r.months_active != null) cur.months.push(r.months_active);
      byReasonMap.set(r.reason, cur);
    });

    const byReason = Array.from(byReasonMap.entries())
      .map(([reason, v]) => ({
        reason,
        label: reasonLabel(reason),
        count: v.count,
        value: v.value,
        pct: inWindow.length ? (v.count / inWindow.length) * 100 : 0,
        avgMonths: v.months.length ? v.months.reduce((a, b) => a + b, 0) / v.months.length : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const monthly: { key: string; label: string; churn: number; value: number }[] = [];
    for (let i = monthsWindow - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = monthStart(d);
      const rows = records.filter((r) => r.churn_month === key);
      monthly.push({
        key,
        label: d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }),
        churn: rows.length,
        value: sumValue(rows),
      });
    }

    const lifetimes = inWindow.map((r) => r.months_active).filter((m): m is number => m != null);

    return {
      churnCurrentMonth: currentMonthRecords.length,
      churnValueCurrentMonth: sumValue(currentMonthRecords),
      churnWindow: inWindow.length,
      churnValueWindow: sumValue(inWindow),
      avgLifetimeWindow: lifetimes.length
        ? lifetimes.reduce((a, b) => a + b, 0) / lifetimes.length
        : 0,
      byReason,
      monthly,
      totalRecords: records.length,
    };
  }, [records, monthsWindow]);
}
