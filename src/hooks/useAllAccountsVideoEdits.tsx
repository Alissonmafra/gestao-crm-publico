import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getCancelledAccountIds } from '@/lib/cancelledClients';
import type { VideoEditLog } from '@/types/videoShoot';

export interface VideoEditWithAccount extends VideoEditLog {
  account: {
    id: string;
    name: string;
  };
}

interface UseAllAccountsVideoEditsFilters {
  year: number;
  month: number; // 0-11
  accountId?: string;
  startDate?: string;
  endDate?: string;
}

export function useAllAccountsVideoEdits(filters: UseAllAccountsVideoEditsFilters) {
  const [logs, setLogs] = useState<VideoEditWithAccount[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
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
      .from('video_edit_logs')
      .select(`
        *,
        account:accounts!video_edit_logs_account_id_fkey (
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
      console.error('Erro ao carregar registros de edição:', error);
      setLoading(false);
      return;
    }

    const transformed: VideoEditWithAccount[] = (data || []).map((row: any) => ({
      ...row,
      account: row.account || { id: row.account_id, name: 'Desconhecido' },
    }));

    setLogs(transformed);
    setLoading(false);
  }, [filters.year, filters.month, filters.accountId, filters.startDate, filters.endDate]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  // Atualiza sozinho quando uma edição é lançada/removida (ex.: cartão concluído)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reload = () => { clearTimeout(timer); timer = setTimeout(() => loadLogs(), 400); };
    const channel = supabase
      .channel(`video-edit-logs-${Math.random().toString(36).slice(2)}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'video_edit_logs' }, reload)
      .subscribe();
    const onVisible = () => { if (document.visibilityState === 'visible') reload(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', reload);
    return () => {
      clearTimeout(timer);
      supabase.removeChannel(channel);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', reload);
    };
  }, [loadLogs]);

  return {
    logs,
    loading,
    refresh: loadLogs,
  };
}
