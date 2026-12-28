import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

export function useLeadFollowUps(leadId?: string | null) {
  const [count, setCount] = useState<number | null>(null);
  const [lastFollowUpAt, setLastFollowUpAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!leadId) {
      setCount(null);
      setLastFollowUpAt(null);
      return;
    }

    const fetchData = async () => {
      setLoading(true);
      try {
        const { data, count: total, error } = await supabase
          .from('lead_interactions')
          .select('created_at', { count: 'exact' })
          .eq('lead_id', leadId)
          .eq('is_follow_up', true)
          .order('created_at', { ascending: false });

        if (error) throw error;

        setCount(total ?? 0);
        setLastFollowUpAt(data && data.length > 0 ? data[0].created_at : null);
      } catch (err) {
        console.error('Erro ao buscar follow-ups:', err);
        setCount(null);
        setLastFollowUpAt(null);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [leadId]);

  return { count, lastFollowUpAt, loading };
}
