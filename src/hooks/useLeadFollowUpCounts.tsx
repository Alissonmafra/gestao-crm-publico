import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export function useLeadFollowUpCounts(accountId?: string | null) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);

  const fetchCounts = useCallback(async () => {
    if (!accountId) {
      setCounts({});
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('lead_interactions')
        .select('lead_id')
        .eq('account_id', accountId)
        .eq('is_follow_up', true);

      if (error) throw error;

      const map: Record<string, number> = {};
      for (const row of data || []) {
        map[row.lead_id] = (map[row.lead_id] || 0) + 1;
      }
      setCounts(map);
    } catch (err) {
      console.error('Erro ao buscar contagem de follow-ups:', err);
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    fetchCounts();
  }, [fetchCounts]);

  return { counts, loading, refetch: fetchCounts };
}
