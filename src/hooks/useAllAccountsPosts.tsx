import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { getCancelledAccountIds } from '@/lib/cancelledClients';
import type { SocialPost } from '@/types/social';

export interface PostWithAccount extends SocialPost {
  account: {
    id: string;
    name: string;
    slug: string;
  };
}

interface UseAllAccountsPostsFilters {
  year: number;
  month: number; // 0-11 (JavaScript month)
  accountId?: string;
  /** Optional explicit date range (overrides year/month). Format: YYYY-MM-DD */
  startDate?: string;
  endDate?: string;
}

export function useAllAccountsPosts(filters: UseAllAccountsPostsFilters) {
  const [posts, setPosts] = useState<PostWithAccount[]>([]);
  const [accounts, setAccounts] = useState<{ id: string; name: string; slug: string }[]>([]);
  const [loading, setLoading] = useState(true);

  // Fonte da lista de clientes: agency_clients (não accounts diretamente) —
  // além de evitar a RLS de accounts esconder clientes de colaboradores sem
  // staff_client_permissions explícito, agency_clients é quem tem o status
  // (ativo/pausado/cancelado/prospecto), então dá pra filtrar cancelados.
  const loadAccounts = useCallback(async () => {
    const { data, error } = await supabase
      .from('agency_clients')
      .select('account_id, name, has_social_media, has_video_maker')
      .not('account_id', 'is', null)
      .neq('status', 'cancelado')
      .order('name');

    if (error) {
      console.error('Erro ao carregar contas:', error);
      return;
    }

    // Só clientes com Social Media E Vídeo Maker no projeto.
    // Dedup por account_id (uma conta pode ter mais de uma ficha em agency_clients)
    const seen = new Set<string>();
    const unique: { id: string; name: string; slug: string }[] = [];
    for (const c of data || []) {
      const id = c.account_id as string | null;
      if (!id || seen.has(id)) continue;
      if (!c.has_social_media || !c.has_video_maker) continue;
      seen.add(id);
      unique.push({ id, name: c.name, slug: '' });
    }
    setAccounts(unique);

  }, []);


  const loadPosts = useCallback(async () => {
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
      .from('social_posts')
      .select(`
        *,
        account:accounts!social_posts_account_id_fkey (
          id,
          name,
          slug
        )
      `)
      .gte('publish_date', startStr)
      .lte('publish_date', endStr)
      .order('publish_date', { ascending: true });

    if (filters.accountId && filters.accountId !== 'all') {
      query = query.eq('account_id', filters.accountId);
    }

    if (cancelledIds.length > 0) {
      query = query.not('account_id', 'in', `(${cancelledIds.join(',')})`);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Erro ao carregar posts:', error);
      setLoading(false);
      return;
    }

    // Transform data to match our type
    const transformedPosts: PostWithAccount[] = (data || []).map((post: any) => ({
      ...post,
      account: post.account || { id: post.account_id, name: 'Desconhecido', slug: '' }
    }));

    setPosts(transformedPosts);
    setLoading(false);
  }, [filters.year, filters.month, filters.accountId, filters.startDate, filters.endDate]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  return {
    posts,
    accounts,
    loading,
    refresh: loadPosts
  };
}
