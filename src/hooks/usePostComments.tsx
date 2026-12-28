import { useState, useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import type { PostComment, CreatePostComment } from '@/types/social';

export function usePostComments(postId: string | null) {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (postId) {
      loadComments();
      
      // Subscribe to realtime changes
      const channel = supabase
        .channel(`post_comments_${postId}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'social_post_comments',
            filter: `post_id=eq.${postId}`,
          },
          () => {
            loadComments();
          }
        )
        .subscribe();

      return () => {
        supabase.removeChannel(channel);
      };
    }
  }, [postId]);

  const loadComments = async () => {
    if (!postId) return;

    try {
      setLoading(true);
      const { data, error } = await supabase
        .from('social_post_comments')
        .select(`
          *,
          author:author_id(id, full_name, email)
        `)
        .eq('post_id', postId)
        .order('created_at', { ascending: true });

      if (error) throw error;
      setComments((data || []) as PostComment[]);
    } catch (error) {
      console.error('Erro ao carregar comentários:', error);
      toast.error('Erro ao carregar comentários');
    } finally {
      setLoading(false);
    }
  };

  const createComment = async (comment: CreatePostComment) => {
    try {
      const { data, error } = await supabase
        .from('social_post_comments')
        .insert(comment)
        .select(`
          *,
          author:author_id(id, full_name, email)
        `)
        .single();

      if (error) throw error;
      
      toast.success('Comentário adicionado');
      loadComments();
      return data as PostComment;
    } catch (error) {
      console.error('Erro ao criar comentário:', error);
      toast.error('Erro ao adicionar comentário');
      throw error;
    }
  };

  const updateComment = async (id: string, message: string) => {
    try {
      const { data, error } = await supabase
        .from('social_post_comments')
        .update({ message })
        .eq('id', id)
        .select(`
          *,
          author:author_id(id, full_name, email)
        `)
        .single();

      if (error) throw error;
      
      toast.success('Comentário atualizado');
      loadComments();
      return data as PostComment;
    } catch (error) {
      console.error('Erro ao atualizar comentário:', error);
      toast.error('Erro ao atualizar comentário');
      throw error;
    }
  };

  const deleteComment = async (id: string) => {
    try {
      const { error } = await supabase
        .from('social_post_comments')
        .delete()
        .eq('id', id);

      if (error) throw error;
      
      toast.success('Comentário removido');
      loadComments();
    } catch (error) {
      console.error('Erro ao deletar comentário:', error);
      toast.error('Erro ao remover comentário');
      throw error;
    }
  };

  return {
    comments,
    loading,
    createComment,
    updateComment,
    deleteComment,
    refresh: loadComments,
  };
}
