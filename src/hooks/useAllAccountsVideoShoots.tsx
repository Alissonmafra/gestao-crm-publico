import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getCancelledAccountIds } from '@/lib/cancelledClients';
import type { VideoShootSchedule, VideoShootItem } from '@/types/videoShoot';

export interface VideoShootWithAccount extends VideoShootSchedule {
  account: {
    id: string;
    name: string;
  };
}

interface UseAllAccountsVideoShootsFilters {
  year: number;
  month: number; // 0-11 (JavaScript month)
  accountId?: string;
  /** Range explícito de datas (sobrepõe year/month). Formato: YYYY-MM-DD */
  startDate?: string;
  endDate?: string;
}

export function useAllAccountsVideoShoots(filters: UseAllAccountsVideoShootsFilters) {
  const [schedules, setSchedules] = useState<VideoShootWithAccount[]>([]);
  const [accounts, setAccounts] = useState<{ id: string; name: string; videos_per_month: number | null }[]>([]);
  const [loading, setLoading] = useState(true);

  // Fonte da lista de clientes: agency_clients (não accounts diretamente) —
  // a RLS de accounts pode esconder clientes de colaboradores sem
  // staff_client_permissions explícito pra aquela conta, e é onde fica o
  // status pra excluir clientes cancelados.
  const loadAccounts = useCallback(async () => {
    const { data, error } = await supabase
      .from('agency_clients')
      .select('account_id, name, has_social_media, has_video_maker, videos_per_month')
      .not('account_id', 'is', null)
      .neq('status', 'cancelado')
      .order('name');

    if (error) {
      console.error('Erro ao carregar clientes:', error);
      return;
    }

    // Só clientes com Social Media E Vídeo Maker no projeto, dedup por account_id
    const seen = new Set<string>();
    const unique: { id: string; name: string; videos_per_month: number | null }[] = [];
    for (const c of data || []) {
      const id = c.account_id as string | null;
      if (!id || seen.has(id)) continue;
      if (!c.has_social_media || !c.has_video_maker) continue;
      seen.add(id);
      unique.push({ id, name: c.name, videos_per_month: c.videos_per_month ?? null });
    }
    setAccounts(unique);
  }, []);


  const loadSchedules = useCallback(async () => {
    setLoading(true);

    let startStr: string;
    let endStr: string;
    if (filters.startDate && filters.endDate) {
      startStr = filters.startDate;
      endStr = filters.endDate;
    } else {
      const startDate = new Date(filters.year, filters.month, 1);
      const endDate = new Date(filters.year, filters.month + 1, 0);
      startStr = startDate.toISOString().slice(0, 10);
      endStr = endDate.toISOString().slice(0, 10);
    }

    const cancelledIds = await getCancelledAccountIds();

    let query = supabase
      .from('video_shoot_schedules')
      .select(`
        *,
        account:accounts!video_shoot_schedules_account_id_fkey (
          id,
          name
        )
      `)
      .gte('data', startStr)
      .lte('data', endStr)
      .order('data', { ascending: true });

    if (filters.accountId && filters.accountId !== 'all') {
      query = query.eq('account_id', filters.accountId);
    }

    if (cancelledIds.length > 0) {
      query = query.not('account_id', 'in', `(${cancelledIds.join(',')})`);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Erro ao carregar agendamentos de vídeo:', error);
      setLoading(false);
      return;
    }

    const transformed: VideoShootWithAccount[] = (data || []).map((row: any) => ({
      ...row,
      items: (row.items || []) as VideoShootItem[],
      account: row.account || { id: row.account_id, name: 'Desconhecido' },
    }));

    setSchedules(transformed);
    setLoading(false);
  }, [filters.year, filters.month, filters.accountId, filters.startDate, filters.endDate]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    loadSchedules();
  }, [loadSchedules]);

  return {
    schedules,
    accounts,
    loading,
    refresh: loadSchedules,
  };
}
