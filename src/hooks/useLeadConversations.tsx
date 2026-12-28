import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type { Lead } from '@/types/lead';

interface Conversation {
  id: string;
  nome: string;
  telefone: string;
  last_message_preview: string | null;
  ultima_interacao_at: string | null;
  has_unread_message: boolean;
  etapa_funil: string;
  stage_id?: string | null;
}

export function useLeadConversations(accountId: string | null) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);

  const markAsRead = useCallback((leadId: string) => {
    // Optimistic local update
    setConversations(prev => 
      prev.map(conv => 
        conv.id === leadId 
          ? { ...conv, has_unread_message: false }
          : conv
      )
    );
    
    // Update in database
    supabase
      .from('leads')
      .update({ has_unread_message: false })
      .eq('id', leadId)
      .then(({ error }) => {
        if (error) console.error('Error marking as read:', error);
      });
  }, []);

  const fetchConversations = useCallback(async (isInitialLoad = false) => {
    if (!accountId) {
      setConversations([]);
      setLoading(false);
      return;
    }

    // Só mostra loading na carga inicial
    if (isInitialLoad) {
      setLoading(true);
    }
    
    try {
      // Fetch leads that have interactions
      const { data, error } = await supabase
        .from('leads')
        .select(`
          id,
          nome,
          telefone,
          last_message_preview,
          ultima_interacao_at,
          has_unread_message,
          etapa_funil,
          stage_id
        `)
        .eq('account_id', accountId)
        .not('ultima_interacao_at', 'is', null)
        .order('ultima_interacao_at', { ascending: false });

      if (error) throw error;

      setConversations(data || []);
    } catch (error) {
      console.error('Error fetching conversations:', error);
      setConversations([]);
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  // Carga inicial com loading
  useEffect(() => {
    fetchConversations(true);
  }, [fetchConversations]);

  // Subscribe to realtime updates com atualização otimista
  useEffect(() => {
    if (!accountId) return;

    const channel = supabase
      .channel(`conversations-${accountId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'leads',
          filter: `account_id=eq.${accountId}`,
        },
        (payload) => {
          const updated = payload.new as Conversation;
          const old = payload.old as Partial<Conversation>;
          
          // Se só mudou has_unread_message, atualiza localmente (sem refetch)
          if (
            old.has_unread_message !== updated.has_unread_message &&
            old.ultima_interacao_at === updated.ultima_interacao_at
          ) {
            setConversations(prev => 
              prev.map(conv => conv.id === updated.id ? { ...conv, ...updated } : conv)
            );
            return;
          }
          
          // Caso contrário, refetch sem loading
          fetchConversations(false);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'leads',
          filter: `account_id=eq.${accountId}`,
        },
        () => {
          // Novo lead - refetch sem loading
          fetchConversations(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [accountId, fetchConversations]);

  return { conversations, loading, refetch: fetchConversations, markAsRead };
}
