import { useState, useEffect, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';

export interface Message {
  id: string;
  message: string | null;
  direction?: string | null;
  created_at: string;
  push_name: string | null;
  media_type: string | null;
  media_url: string | null;
  media_duration: number | null;
  media_filename: string | null;
  status?: 'sending' | 'sent' | 'error';
  isOptimistic?: boolean;
}

export function useLeadMessages(leadId: string | null) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchMessages = useCallback(async () => {
    if (!leadId) {
      setMessages([]);
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('lead_interactions')
        .select('id, message, direction, created_at, push_name, media_type, media_url, media_duration, media_filename')
        .eq('lead_id', leadId)
        .order('created_at', { ascending: true });

      if (error) throw error;

      setMessages((data as unknown as Message[]) || []);
    } catch (error) {
      console.error('Error fetching messages:', error);
      setMessages([]);
    } finally {
      setLoading(false);
    }
  }, [leadId]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  // Subscribe to realtime updates
  useEffect(() => {
    if (!leadId) return;

    const channel = supabase
      .channel(`messages-${leadId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'lead_interactions',
          filter: `lead_id=eq.${leadId}`,
        },
        (payload) => {
          const newMessage = payload.new as Message;
          setMessages((prev) => {
            // Check if we have an optimistic message with similar content
            const optimisticIndex = prev.findIndex(
              msg => msg.isOptimistic && 
                     msg.message === newMessage.message &&
                     msg.direction === 'out'
            );
            
            if (optimisticIndex !== -1) {
              // Replace optimistic message with real one
              const updated = [...prev];
              updated[optimisticIndex] = newMessage;
              return updated;
            }
            
            // Check if message already exists (avoid duplicates)
            if (prev.some(msg => msg.id === newMessage.id)) {
              return prev;
            }
            
            return [...prev, newMessage];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [leadId]);

  // Add optimistic message (appears instantly)
  const addOptimisticMessage = useCallback((text: string): string => {
    const tempId = crypto.randomUUID();
    const optimisticMsg: Message = {
      id: tempId,
      message: text,
      direction: 'out',
      created_at: new Date().toISOString(),
      push_name: null,
      media_type: null,
      media_url: null,
      media_duration: null,
      media_filename: null,
      status: 'sending',
      isOptimistic: true,
    };
    setMessages(prev => [...prev, optimisticMsg]);
    return tempId;
  }, []);

  // Update message status after send attempt
  const updateMessageStatus = useCallback((tempId: string, status: 'sent' | 'error') => {
    setMessages(prev => 
      prev.map(msg => 
        msg.id === tempId ? { ...msg, status } : msg
      )
    );
  }, []);

  return { 
    messages, 
    loading, 
    refetch: fetchMessages,
    addOptimisticMessage,
    updateMessageStatus,
  };
}
