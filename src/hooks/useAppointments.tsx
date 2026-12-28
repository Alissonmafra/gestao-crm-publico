import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useCurrentAccount } from './useCurrentAccount';
import { useToast } from '@/hooks/use-toast';

export interface Appointment {
  id: string;
  account_id: string;
  lead_id: string | null;
  google_event_id: string | null;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  location: string | null;
  attendee_email: string | null;
  attendee_name: string | null;
  attendee_phone: string | null;
  status: string;
  reminder_sent: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  lead?: {
    id: string;
    nome: string;
    telefone: string;
    email: string | null;
  } | null;
}

interface CreateAppointmentData {
  title: string;
  description?: string;
  start_time: string;
  end_time: string;
  location?: string;
  attendee_email?: string;
  attendee_name?: string;
  attendee_phone?: string;
  lead_id?: string;
}

interface UpdateAppointmentData extends Partial<CreateAppointmentData> {
  id: string;
  status?: string;
}

export function useAppointments() {
  const { currentAccountId } = useCurrentAccount();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: appointments = [], isLoading, refetch } = useQuery({
    queryKey: ['appointments', currentAccountId],
    queryFn: async () => {
      if (!currentAccountId) return [];

      const { data, error } = await supabase
        .from('appointments')
        .select(`
          *,
          lead:leads(id, nome, telefone, email)
        `)
        .eq('account_id', currentAccountId)
        .order('start_time', { ascending: true });

      if (error) throw error;
      return data as Appointment[];
    },
    enabled: !!currentAccountId,
  });

  const createAppointment = useMutation({
    mutationFn: async (data: CreateAppointmentData) => {
      if (!currentAccountId) throw new Error('No account selected');

      const session = await supabase.auth.getSession();
      
      // Try to create via Google Calendar API
      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar?action=create-event`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
          body: JSON.stringify({
            account_id: currentAccountId,
            ...data,
          }),
        }
      );

      const result = await response.json();

      if (result.error) {
        // If Google Calendar not connected, create locally only
        if (result.error === 'Google Calendar not connected') {
          const { data: appointment, error } = await supabase
            .from('appointments')
            .insert({
              account_id: currentAccountId,
              ...data,
              status: 'scheduled',
            })
            .select()
            .single();

          if (error) throw error;
          return appointment;
        }
        throw new Error(result.error);
      }

      return result.appointment;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments', currentAccountId] });
      toast({
        title: 'Sucesso!',
        description: 'Agendamento criado com sucesso',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro',
        description: error.message || 'Falha ao criar agendamento',
        variant: 'destructive',
      });
    },
  });

  const updateAppointment = useMutation({
    mutationFn: async ({ id, ...data }: UpdateAppointmentData) => {
      if (!currentAccountId) throw new Error('No account selected');

      const session = await supabase.auth.getSession();

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar?action=update-event`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
          body: JSON.stringify({
            account_id: currentAccountId,
            appointment_id: id,
            ...data,
          }),
        }
      );

      const result = await response.json();

      if (result.error && result.error !== 'Google Calendar not connected') {
        throw new Error(result.error);
      }

      // Update locally if Google Calendar failed or not connected
      if (result.error === 'Google Calendar not connected') {
        const { error } = await supabase
          .from('appointments')
          .update(data)
          .eq('id', id);

        if (error) throw error;
      }

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments', currentAccountId] });
      toast({
        title: 'Sucesso!',
        description: 'Agendamento atualizado',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro',
        description: error.message || 'Falha ao atualizar agendamento',
        variant: 'destructive',
      });
    },
  });

  const deleteAppointment = useMutation({
    mutationFn: async (id: string) => {
      if (!currentAccountId) throw new Error('No account selected');

      const session = await supabase.auth.getSession();

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar?action=delete-event`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
          body: JSON.stringify({
            account_id: currentAccountId,
            appointment_id: id,
          }),
        }
      );

      const result = await response.json();

      if (result.error && result.error !== 'Google Calendar not connected') {
        throw new Error(result.error);
      }

      // Delete locally if Google Calendar failed or not connected
      if (result.error === 'Google Calendar not connected') {
        const { error } = await supabase
          .from('appointments')
          .delete()
          .eq('id', id);

        if (error) throw error;
      }

      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['appointments', currentAccountId] });
      toast({
        title: 'Sucesso!',
        description: 'Agendamento removido',
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro',
        description: error.message || 'Falha ao remover agendamento',
        variant: 'destructive',
      });
    },
  });

  const syncWithGoogle = useMutation({
    mutationFn: async () => {
      if (!currentAccountId) throw new Error('No account selected');

      const session = await supabase.auth.getSession();

      const response = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/google-calendar?action=sync`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${session.data.session?.access_token}`,
          },
          body: JSON.stringify({
            account_id: currentAccountId,
          }),
        }
      );

      const result = await response.json();

      if (result.error) {
        throw new Error(result.error);
      }

      return result;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['appointments', currentAccountId] });
      toast({
        title: 'Sincronizado!',
        description: `${data.synced} eventos sincronizados do Google Calendar`,
      });
    },
    onError: (error: Error) => {
      toast({
        title: 'Erro',
        description: error.message || 'Falha ao sincronizar',
        variant: 'destructive',
      });
    },
  });

  return {
    appointments,
    isLoading,
    refetch,
    createAppointment,
    updateAppointment,
    deleteAppointment,
    syncWithGoogle,
  };
}
