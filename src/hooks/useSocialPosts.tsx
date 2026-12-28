import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from './useCurrentAccount';
import { toast } from 'sonner';
import { format } from 'date-fns';
import type { SocialPost, CreateSocialPost, UpdateSocialPost, PostStatus, ClientApprovalStatus } from '@/types/social';

export async function notifyPostChange(postId: string, action: string, changedBy: string, details?: Record<string, any>) {
  try {
    supabase.functions.invoke('notify-post-change', {
      body: { post_id: postId, action, changed_by: changedBy, details },
    });
  } catch (err) {
    console.error('Erro ao enviar notificação:', err);
  }
}

export function useSocialPosts(filters?: {
  startDate?: Date;
  endDate?: Date;
  status?: PostStatus;
  channel?: string;
  clientApprovalStatus?: ClientApprovalStatus;
}) {
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [loading, setLoading] = useState(true);
  const { currentAccountId } = useCurrentAccount();

  // Converter para primitivos ESTÁVEIS para evitar loop infinito
  // Usar format() em vez de toISOString() para evitar problemas de timezone
  const startDateStr = filters?.startDate ? format(filters.startDate, 'yyyy-MM-dd') : undefined;
  const endDateStr = filters?.endDate ? format(filters.endDate, 'yyyy-MM-dd') : undefined;
  const statusFilter = filters?.status;
  const channelFilter = filters?.channel;
  const clientApprovalFilter = filters?.clientApprovalStatus;

  const loadPosts = useCallback(async () => {
    if (!currentAccountId) return;

    try {
      setLoading(true);
      let query = supabase
        .from('social_posts')
        .select(`
          *,
          responsible:profiles!social_posts_responsible_id_fkey(id, full_name, email),
          created_by_profile:profiles!social_posts_created_by_fkey(id, full_name, email),
          client_approved_by_profile:profiles!social_posts_client_approved_by_fkey(id, full_name, email),
          status_updated_by_profile:profiles!social_posts_status_updated_by_fkey(id, full_name, email)
        `)
        .eq('account_id', currentAccountId)
        .order('publish_date', { ascending: true });

      // Apply filters usando valores primitivos
      if (startDateStr) {
        query = query.gte('publish_date', startDateStr);
      }
      if (endDateStr) {
        query = query.lte('publish_date', endDateStr);
      }
      if (statusFilter) {
        query = query.eq('status', statusFilter);
      }
      if (channelFilter) {
        query = query.eq('channel', channelFilter);
      }
      if (clientApprovalFilter) {
        query = query.eq('client_approval_status', clientApprovalFilter);
      }

      const { data, error } = await query;

      if (error) throw error;
      setPosts((data || []) as SocialPost[]);
    } catch (error) {
      console.error('Erro ao carregar posts:', error);
      toast.error('Erro ao carregar posts');
    } finally {
      setLoading(false);
    }
  }, [currentAccountId, startDateStr, endDateStr, statusFilter, channelFilter, clientApprovalFilter]);

  useEffect(() => {
    if (!currentAccountId) return;

    loadPosts();
    
    // Subscribe to realtime changes
    const channel = supabase
      .channel('social_posts_changes')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'social_posts',
          filter: `account_id=eq.${currentAccountId}`,
        },
        () => {
          loadPosts();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentAccountId, loadPosts]);

  const createPost = async (post: CreateSocialPost) => {
    try {
      const { data, error } = await supabase
        .from('social_posts')
        .insert(post)
        .select(`
          *,
          responsible:profiles!social_posts_responsible_id_fkey(id, full_name, email),
          created_by_profile:profiles!social_posts_created_by_fkey(id, full_name, email),
          status_updated_by_profile:profiles!social_posts_status_updated_by_fkey(id, full_name, email)
        `)
        .single();

      if (error) throw error;
      
      toast.success('Post criado com sucesso');
      loadPosts();
      return data as SocialPost;
    } catch (error) {
      console.error('Erro ao criar post:', error);
      toast.error('Erro ao criar post');
      throw error;
    }
  };

  const updatePost = async (id: string, updates: UpdateSocialPost) => {
    try {
      const { data, error } = await supabase
        .from('social_posts')
        .update(updates)
        .eq('id', id)
        .select(`
          *,
          responsible:profiles!social_posts_responsible_id_fkey(id, full_name, email),
          created_by_profile:profiles!social_posts_created_by_fkey(id, full_name, email),
          client_approved_by_profile:profiles!social_posts_client_approved_by_fkey(id, full_name, email),
          status_updated_by_profile:profiles!social_posts_status_updated_by_fkey(id, full_name, email)
        `)
        .single();

      if (error) throw error;
      
      toast.success('Post atualizado com sucesso');
      loadPosts();
      return data as SocialPost;
    } catch (error) {
      console.error('Erro ao atualizar post:', error);
      toast.error('Erro ao atualizar post');
      throw error;
    }
  };

  const deletePost = async (id: string) => {
    try {
      const { error } = await supabase
        .from('social_posts')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      toast.success('Post deletado com sucesso');
      loadPosts();
    } catch (error) {
      console.error('Erro ao deletar post:', error);
      toast.error('Erro ao deletar post');
      throw error;
    }
  };

  const approvePost = async (id: string, userId: string) => {
    return updatePost(id, {
      client_approval_status: 'aprovado',
      client_approval_at: new Date().toISOString(),
      client_approved_by: userId,
      status: 'aprovado_para_publicar',
    });
  };

  const rejectPost = async (id: string, userId: string) => {
    return updatePost(id, {
      client_approval_status: 'reprovado',
      client_approval_at: new Date().toISOString(),
      client_approved_by: userId,
      status: 'reprovado',
    });
  };

  return {
    posts,
    loading,
    createPost,
    updatePost,
    deletePost,
    approvePost,
    rejectPost,
    refresh: loadPosts,
  };
}
