import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface VideoEditPlan {
  id: string;
  account_id: string;
  week_start: string; // YYYY-MM-DD (segunda-feira)
  planejado: number;
}

export function useVideoEditPlans(weekStart: string) {
  const [plans, setPlans] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('video_edit_plans')
      .select('account_id, planejado')
      .eq('week_start', weekStart);

    if (error) {
      console.error('Erro ao carregar planejamento de edições:', error);
      setLoading(false);
      return;
    }

    const map: Record<string, number> = {};
    for (const row of data || []) map[row.account_id] = row.planejado ?? 0;
    setPlans(map);
    setLoading(false);
  }, [weekStart]);

  useEffect(() => {
    load();
  }, [load]);

  const setPlan = useCallback(
    async (accountId: string, planejado: number) => {
      const previous = plans[accountId];
      setPlans((p) => ({ ...p, [accountId]: planejado }));

      const { data: userData } = await supabase.auth.getUser();
      const { error } = await supabase.from('video_edit_plans').upsert(
        {
          account_id: accountId,
          week_start: weekStart,
          planejado,
          created_by: userData.user?.id || null,
        },
        { onConflict: 'account_id,week_start' }
      );

      if (error) {
        console.error('Erro ao salvar planejamento:', error);
        toast.error('Não foi possível salvar o planejado: ' + error.message);
        setPlans((p) => ({ ...p, [accountId]: previous ?? 0 }));
      }
    },
    [plans, weekStart]
  );

  return { plans, loading, setPlan, refresh: load };
}
