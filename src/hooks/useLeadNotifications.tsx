import { useEffect } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';
import { MessageCircle } from 'lucide-react';
import { playNotificationSound } from '@/lib/notificationSound';

export function useLeadNotifications(accountId: string | null) {
  useEffect(() => {
    if (!accountId) return;

    const channel = supabase
      .channel(`lead-notifications-${accountId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'leads',
          filter: `account_id=eq.${accountId}`,
        },
        (payload) => {
          const newData = payload.new as any;
          const oldData = payload.old as any;

          if (newData.has_unread_message && !oldData.has_unread_message) {
            playNotificationSound();

            toast.info(`Nova mensagem de ${newData.nome}`, {
              description: newData.last_message_preview || 'Clique para ver',
              icon: <MessageCircle className="h-5 w-5 text-green-500" />,
              duration: 8000,
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [accountId]);
}
