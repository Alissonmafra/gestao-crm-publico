import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { playNotificationSound } from '@/lib/notificationSound';


export const ACTIVITY_KINDS = [
  'indicacao_recebida',
  'reuniao_agendada',
  'reuniao_realizada',
  'reuniao_lead_anuncio',
  'reuniao_lead_organico',
  'reuniao_lead_indicacao',
  'reuniao_lead_social_selling',
  'follow_up',
  'social_selling',
  'contrato_fechado_indicacao',
] as const;

export type ActivityKind = typeof ACTIVITY_KINDS[number];

export const ACTIVITY_LABELS: Record<ActivityKind, string> = {
  indicacao_recebida: 'Indicações recebidas',
  reuniao_agendada: 'Reuniões agendadas',
  reuniao_realizada: 'Reuniões realizadas',
  reuniao_lead_anuncio: 'Reunião — Lead de Anúncio',
  reuniao_lead_organico: 'Reunião — Lead Orgânico',
  reuniao_lead_indicacao: 'Reunião — Lead de Indicação',
  reuniao_lead_social_selling: 'Reunião — Lead de Social Selling',
  follow_up: 'Follow-ups',
  social_selling: 'Social selling',
  contrato_fechado_indicacao: 'Contratos fechados via indicação',
};

export const ACTIVITY_COLORS: Record<ActivityKind, string> = {
  indicacao_recebida: '#2563eb',
  reuniao_agendada: '#8b5cf6',
  reuniao_realizada: '#16a34a',
  reuniao_lead_anuncio: '#db2777',
  reuniao_lead_organico: '#10b981',
  reuniao_lead_indicacao: '#7c3aed',
  reuniao_lead_social_selling: '#0284c7',
  follow_up: '#f97316',
  social_selling: '#0ea5e9',
  contrato_fechado_indicacao: '#e11d48',
};

export interface CommercialActivity {
  id: string;
  account_id: string;
  staff_id: string | null;
  activity_date: string;
  kind: ActivityKind;
  quantity: number;
  referrer_name: string | null;
  referred_name: string | null;
  client_name: string | null;
  contract_value: number | null;
  notes: string | null;
  source: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  staff?: { id: string; name: string } | null;
}

export function useCommercialActivities(fromDate: string, toDate: string, staffId?: string) {
  return useQuery({
    queryKey: ['commercial-activities', fromDate, toDate, staffId || 'all'],
    queryFn: async () => {
      let query = supabase
        .from('commercial_activities')
        .select('*, staff:agency_staff(id, name)')
        .gte('activity_date', fromDate)
        .lte('activity_date', toDate)
        .order('activity_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (staffId) query = query.eq('staff_id', staffId);
      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as unknown as CommercialActivity[];
    },
  });
}

export function useCreateActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (payload: Partial<CommercialActivity>) => {
      const userId = (await supabase.auth.getUser()).data.user?.id;
      let accountId = payload.account_id ?? null;
      if (!accountId && userId) {
        const { data: prof } = await supabase
          .from('profiles')
          .select('account_id')
          .eq('id', userId)
          .maybeSingle();
        accountId = prof?.account_id ?? null;
      }
      const { error } = await supabase.from('commercial_activities').insert({
        ...payload,
        account_id: accountId,
        created_by: userId,
      } as never);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['commercial-activities'] });
      playNotificationSound();
      toast.success('Lançamento registrado');
    },

    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<CommercialActivity> & { id: string }) => {
      const cleaned = { ...patch };
      delete (cleaned as any).staff;
      delete (cleaned as any).created_at;
      delete (cleaned as any).updated_at;
      const { error } = await supabase.from('commercial_activities').update(cleaned as never).eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['commercial-activities'] });
      toast.success('Atualizado');
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useDeleteActivity() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('commercial_activities').delete().eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['commercial-activities'] });
      toast.success('Excluído');
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export interface ActivityNameEntry {
  name: string;
  staffId: string | null;
  stages: { kind: ActivityKind; date: string }[];
}

/** Nomes (clientes/leads e indicadores) já lançados nos últimos 180 dias, agrupados. */
export function useActivityNameHistory() {
  return useQuery({
    queryKey: ['commercial-activity-names'],
    queryFn: async () => {
      const since = new Date();
      since.setDate(since.getDate() - 180);
      const { data, error } = await supabase
        .from('commercial_activities')
        .select('kind, activity_date, client_name, referrer_name, staff_id')
        .gte('activity_date', since.toISOString().slice(0, 10))
        .order('activity_date', { ascending: false });
      if (error) throw error;

      const norm = (s: string) => s.trim().toLowerCase();
      const clients = new Map<string, ActivityNameEntry>();
      const referrers = new Map<string, ActivityNameEntry>();

      const push = (map: Map<string, ActivityNameEntry>, raw: string | null, row: any) => {
        const name = (raw || '').trim();
        if (!name) return;
        const key = norm(name);
        const existing = map.get(key);
        if (existing) {
          existing.stages.push({ kind: row.kind, date: row.activity_date });
        } else {
          map.set(key, {
            name,
            staffId: row.staff_id ?? null,
            stages: [{ kind: row.kind, date: row.activity_date }],
          });
        }
      };

      (data || []).forEach((row: any) => {
        push(clients, row.client_name, row);
        push(referrers, row.referrer_name, row);
      });

      const sortByName = (a: ActivityNameEntry, b: ActivityNameEntry) => a.name.localeCompare(b.name, 'pt-BR');
      return {
        clients: Array.from(clients.values()).sort(sortByName),
        referrers: Array.from(referrers.values()).sort(sortByName),
      };
    },
    staleTime: 60_000,
  });
}
