import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';

export interface MonthlyPostCount {
  total: number;
  videos: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * Conta os posts realmente cadastrados no mês por conta (account_id),
 * separando quantos são de formato "Vídeo".
 */
export function useMonthlyPostCounts(year: number, month: number) {
  const start = `${year}-${pad(month + 1)}-01`;
  const lastDay = new Date(year, month + 1, 0).getDate();
  const end = `${year}-${pad(month + 1)}-${pad(lastDay)}`;

  const query = useQuery({
    queryKey: ['monthly-post-counts', start, end],
    queryFn: async () => {
      const map = new Map<string, MonthlyPostCount>();
      const pageSize = 1000;
      let from = 0;

      // Paginação: a Data API limita a 1000 linhas por requisição
      for (;;) {
        const { data, error } = await supabase
          .from('social_posts')
          .select('account_id, form')
          .gte('publish_date', start)
          .lte('publish_date', end)
          .range(from, from + pageSize - 1);

        if (error) throw error;
        const rows = data || [];

        for (const row of rows) {
          if (!row.account_id) continue;
          const entry = map.get(row.account_id) || { total: 0, videos: 0 };
          entry.total += 1;
          // "Vídeo" ou "Video"
          if (/^v[ií]deo$/i.test((row.form || '').trim())) entry.videos += 1;
          map.set(row.account_id, entry);
        }

        if (rows.length < pageSize) break;
        from += pageSize;
      }

      return map;
    },
  });

  const counts = query.data ?? new Map<string, MonthlyPostCount>();

  const getCounts = (accountId: string | null | undefined): MonthlyPostCount =>
    (accountId && counts.get(accountId)) || { total: 0, videos: 0 };

  return { counts, getCounts, loading: query.isLoading };
}
