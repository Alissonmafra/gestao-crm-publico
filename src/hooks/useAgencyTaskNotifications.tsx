import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useEffect } from 'react';
import type { AgencyTaskNotification } from '@/types/agency-task';
import { playNotificationSound } from '@/lib/notificationSound';


export function useIsAgencyMember() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ['is-agency-member', user?.id],
    enabled: !!user,
    // Falha de rede/timeout não pode virar tela presa em "Carregando..." —
    // tenta de novo e, se persistir, a tela mostra erro com botão de recarregar.
    retry: 2,
    retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 4000),
    queryFn: async () => {
      // Admin?
      const { data: roleRow, error: roleErr } = await supabase
        .from('user_roles')
        .select('role')
        .eq('user_id', user!.id)
        .eq('role', 'admin')
        .maybeSingle();
      if (roleErr) throw roleErr;
      if (roleRow) return { isMember: true, isAdmin: true, staffId: null as string | null };
      // Staff?
      const { data: staff, error: staffErr } = await supabase
        .from('agency_staff')
        .select('id,is_active')
        .eq('user_id', user!.id)
        .maybeSingle();
      if (staffErr) throw staffErr;
      if (staff?.is_active) return { isMember: true, isAdmin: false, staffId: staff.id };
      return { isMember: false, isAdmin: false, staffId: null };
    },
  });
}

export function useAgencyTaskNotifications() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const query = useQuery({
    queryKey: ['agency-task-notifications', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('agency_task_notifications')
        .select('*')
        .eq('recipient_user_id', user!.id)
        .order('created_at', { ascending: false })
        .limit(30);
      if (error) throw error;
      return (data || []) as AgencyTaskNotification[];
    },
  });

  useEffect(() => {
    if (!user) return;
    const ch = supabase
      .channel(`task-notif-${user.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'agency_task_notifications',
          filter: `recipient_user_id=eq.${user.id}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') playNotificationSound();
          qc.invalidateQueries({ queryKey: ['agency-task-notifications', user.id] });
        }
      )

      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [user, qc]);

  return query;
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from('agency_task_notifications')
        .update({ read_at: new Date().toISOString() })
        .eq('id', id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agency-task-notifications'] }),
  });
}

export function useMarkAllNotificationsRead() {
  const { user } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      if (!user) return;
      const { error } = await supabase
        .from('agency_task_notifications')
        .update({ read_at: new Date().toISOString() })
        .is('read_at', null)
        .eq('recipient_user_id', user.id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['agency-task-notifications'] }),
  });
}
